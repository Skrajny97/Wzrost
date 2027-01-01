// The week of the Opiekunowie Grodu (data/keeper.json `week`; the rules in
// src/engine/keeper.js; DECISIONS.md, „Opiekun Grodu”): on Thursday every guild
// with a hatched Opiekun learns whose it will fight, on Sunday evening the two
// meet. Till then the members of both guilds duel those of the other, each with
// the saved character of the one nearest in level, as the Podbój's echoes are
// fought (arenaDuel), a duel a day and those not used kept; what a guild has won
// makes its Opiekun stronger, by its members in the game, so a small guild may win
// with a large one. A guild left without a pair meets a wild Opiekun, and its
// members duel those nearest in any other guild.
//
// The minute's work draws the pairs once a week and fights the fights once each
// (settleKeeperWeek), written with what they brought: the guild's Sława
// (guild_keeper_results, counted in guild-fame.js) and a chest for each member
// who helped or duelled that week, opened by itself.

import {
  arenaDuel,
  beastPower,
  duelsPower,
  keeperAt,
  keeperBeast,
  keeperFight,
  keeperPairs,
  keeperPlay,
  questPeriod,
  zoneTime,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { assertion, atomically } from './atomic.js';
import { fightersOf } from './conquest.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { guildKeeperOn } from './features.js';
import { chronicle } from './guild-chronicle.js';
import { ApiError } from './http.js';
import { numberText } from './i18n.js';

const DAY = 24 * 3600000;
// How many fights a minute's work fights: those of every guild in the first few minutes.
const A_MINUTE = 30;

const rules = () => content().keeper;
const words = () => rules().texts;
const errors = () => words().errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const newSeed = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
const kindOf = (id) => rules().kinds.find((kind) => kind.id === id);
// An Opiekun by the name its guild gave it, else by its kind's in the reader's language: what
// is kept of a fight or of a night holds only the name given, or null.
export const calledOf = ({ kind, name }) => name ?? kindOf(kind).name;
const activeSince = (now) => now - rules().care.activeDays * DAY;

// The week around `now` (Monday's date): when its rivals are known and when
// they meet, by the Polish clock.
export function keeperWeek(now) {
  const { key, startsAt } = questPeriod('weekly', now, content());
  const { timeZone } = content().quests;
  const { starting, ending } = rules().week;
  return { key, startsAt: zoneTime(startsAt, timeZone, starting.day, starting.hour), endsAt: zoneTime(startsAt, timeZone, ending.day, ending.hour) };
}

// How many days a week's duels last, each with its own.
const daysOf = (week) => Math.ceil((week.endsAt - week.startsAt) / DAY);

// Who fights for a guild: its Opiekun, or the old one on guard while the young one is
// growing, by the care for the young one.
function keeperOnGuard(row, now) {
  const keeper = { ...keeperAt(JSON.parse(row.state), now, content()), gear: gearRanks(row) };
  return row.old ? { ...keeper, ...JSON.parse(row.old) } : keeper;
}

// The guild's gear: the rank of each piece, by its id.
export const gearRanks = (row) => Object.fromEntries(Object.entries(JSON.parse(row.gear ?? '{}')).map(([id, { rank }]) => [id, rank]));

// --- The draw ------------------------------------------------------------------

async function drawPairs(db, week, now) {
  const [{ results: keepers }, { results: before }] = await db.batch([
    db.prepare('SELECT k.guild_id, k.kind, k.state, k.old, k.gear FROM guild_keepers k ORDER BY k.guild_id'),
    db.prepare('SELECT guild_id, rival_id FROM guild_keeper_fights WHERE week = (SELECT MAX(week) FROM guild_keeper_fights WHERE week < ?)').bind(week.key),
  ]);
  const ready = keepers
    .map((row) => ({ id: row.guild_id, keeper: keeperOnGuard(row, now) }))
    .filter(({ keeper }) => keeper.stage !== 'egg' && !keeper.gone)
    .map(({ id, keeper }) => ({ id, stage: keeper.stage, power: beastPower(keeperBeast({ ...keeper, name: '' }, 0, content())) }));
  const seed = newSeed();
  const pairs = keeperPairs(ready, before.map((one) => [one.guild_id, one.rival_id]), seed);
  if (pairs.length === 0) return;
  const { kinds } = rules();
  const stageOf = new Map(ready.map((one) => [one.id, one.stage]));
  await db.batch(
    pairs.map(([guildId, rivalId], index) =>
      db
        .prepare('INSERT OR IGNORE INTO guild_keeper_fights (week, guild_id, rival_id, wild, seed, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(
          week.key,
          guildId,
          rivalId,
          // The wild one: any kind, as grown as the guild's own.
          rivalId === null ? JSON.stringify({ kind: kinds[(Number.parseInt(seed.slice(0, 6), 16) + index) % kinds.length].id, stage: stageOf.get(guildId) }) : null,
          `${seed}:${index}`,
          week.startsAt,
          week.endsAt,
        ),
    ),
  );
}

// --- The fight -------------------------------------------------------------------

// The sides of a fight as they stand at `now`: each Opiekun ready to fight, with the
// duels its guild has won, or a wild one.
async function sidesOf(db, fight, now) {
  const ids = [fight.guild_id, fight.rival_id].filter((id) => id !== null);
  const [{ results: rows }, { results: duels }] = await db.batch([
    db
      .prepare(
        `SELECT k.guild_id, k.kind, k.name, k.state, k.old, k.gear, g.name AS guild, g.tag,
           (SELECT COUNT(*) FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id WHERE m.guild_id = k.guild_id AND COALESCE(u.seen_at, 0) >= ?) AS active
         FROM guild_keepers k JOIN guilds g ON g.id = k.guild_id WHERE k.guild_id IN (SELECT value FROM json_each(?))`,
      )
      .bind(activeSince(now), JSON.stringify(ids)),
    db.prepare('SELECT guild_id, SUM(won) AS won FROM guild_keeper_duels WHERE week = ? AND guild_id IN (SELECT value FROM json_each(?)) GROUP BY guild_id').bind(fight.week, JSON.stringify(ids)),
  ]);
  const week = { startsAt: fight.starts_at, endsAt: fight.ends_at };
  const own = [fight.guild_id, fight.rival_id].map((id) => {
    const row = id !== null && rows.find((one) => one.guild_id === id);
    const keeper = row && keeperOnGuard(row, now);
    if (!keeper || keeper.stage === 'egg') return null;
    const won = duels.find((one) => one.guild_id === id)?.won ?? 0;
    const name = (row.old ? keeper.name : row.name) ?? null;
    return { id, wild: false, kind: keeper.kind, stage: keeper.stage, name, guild: row.guild, tag: row.tag, won, beast: keeperBeast({ ...keeper, name: calledOf({ kind: keeper.kind, name }) }, duelsPower(won, row.active, daysOf(week), content()), content()) };
  });
  return own.map((side, index) => side ?? wildSide(fight, own[1 - index]));
}

// A wild one: as drawn with the pairs, or in the place of a guild gone since or of one
// whose Opiekun has left, and then of any kind, as grown as the Opiekun it meets (`foe`).
function wildSide(fight, foe) {
  const { kinds, week } = rules();
  const { kind, stage } = fight.wild ? JSON.parse(fight.wild) : { kind: kinds[fight.id % kinds.length].id, stage: foe?.stage ?? 'baby' };
  return { id: null, wild: true, kind, stage, name: null, guild: null, tag: null, won: 0, beast: keeperBeast({ kind, stage, name: kind, path: { strength: 1, stamina: 1, wisdom: 1 }, fit: week.wild.power }, 0, content()) };
}

async function fightOut(db, fight, now) {
  const sides = await sidesOf(db, fight, fight.ends_at);
  const { winner, turns } = keeperFight([sides[0].beast, sides[1].beast], fight.seed, content());
  const { fame } = rules().week;
  const result = { winner, sides: sides.map(({ beast, ...side }) => ({ ...side, hp: beast.hp })), turns };
  const own = sides.map((side, index) => ({ ...side, index, rival: sides[1 - index] })).filter((side) => !side.wild);
  await atomically(
    db,
    [
      assertion(db, '(SELECT ended_at FROM guild_keeper_fights WHERE id = ?) IS NULL', [fight.id]),
      db.prepare('UPDATE guild_keeper_fights SET ended_at = ?, result = ? WHERE id = ?').bind(now, JSON.stringify(result), fight.id),
      ...own.flatMap((side) => {
        const won = side.index === winner;
        const { rival } = side;
        return [
          db.prepare('INSERT OR IGNORE INTO guild_keeper_results (week, guild_id, won, fame) VALUES (?, ?, ?, ?)').bind(fight.week, side.id, won ? 1 : 0, won ? fame.won : fame.lost),
          // A chest for each who helped or duelled for the guild that week.
          db
            .prepare(
              `INSERT OR IGNORE INTO guild_keeper_chests (character_id, week, guild_id, won, created_at)
               SELECT m.character_id, ?1, m.guild_id, ?2, ?3 FROM guild_members m WHERE m.guild_id = ?4
                 AND (EXISTS (SELECT 1 FROM guild_keeper_cares k WHERE k.character_id = m.character_id AND k.guild_id = ?4 AND k.week = ?1 AND k.helps > 0)
                   OR EXISTS (SELECT 1 FROM guild_keeper_duels d WHERE d.character_id = m.character_id AND d.guild_id = ?4 AND d.week = ?1))`,
            )
            .bind(fight.week, won ? 1 : 0, now, side.id),
          chronicle(
            db,
            side.id,
            rival.wild ? (won ? 'keeperWonWild' : 'keeperLostWild') : won ? 'keeperWon' : 'keeperLost',
            { beast: side.kind, ...(side.name && { name: side.name }), form: side.stage, rivalBeast: rival.kind, ...(rival.name && { rivalName: rival.name }), ...(!rival.wild && { guild: rival.guild, tag: rival.tag }) },
            now,
            { once: `keeper:fight:${fight.week}` },
          ),
        ];
      }),
    ],
    () => new ApiError(409, 'changed', errors().changed),
  );
}

// The minute's work: the week's pairs once Thursday has come, and the fights
// whose hour has struck. The rows of the weeks before the last go.
export async function settleKeeperWeek(db, now) {
  if (!guildKeeperOn()) return;
  const week = keeperWeek(now);
  if (now >= week.startsAt && now < week.endsAt && !(await db.prepare('SELECT 1 FROM guild_keeper_fights WHERE week = ? LIMIT 1').bind(week.key).first())) {
    await drawPairs(db, week, now);
    const { key } = questPeriod('weekly', now - 14 * DAY, content());
    await db.batch(['guild_keeper_fights', 'guild_keeper_duels'].map((table) => db.prepare(`DELETE FROM ${table} WHERE week < ?`).bind(key)));
  }
  const { results } = await db.prepare('SELECT * FROM guild_keeper_fights WHERE ended_at IS NULL AND ends_at <= ? ORDER BY id LIMIT ?').bind(now, A_MINUTE).all();
  for (const fight of results) await fightOut(db, fight, now).catch((error) => console.error(error));
}

// --- The page ----------------------------------------------------------------------

// The newest fight of a guild, or null; its own side by its place in the row.
async function newestFight(db, guildId) {
  const fight = await db.prepare('SELECT * FROM guild_keeper_fights WHERE guild_id = ?1 OR rival_id = ?1 ORDER BY id DESC LIMIT 1').bind(guildId).first();
  return fight && { fight, own: fight.guild_id === guildId ? 0 : 1 };
}

// The duels a character may still fight today: those of the days gone by too.
function duelsLeft(fight, used, now) {
  const day = questPeriod('daily', now, content());
  const first = questPeriod('daily', fight.starts_at, content());
  const days = Math.round((day.startsAt - first.startsAt) / DAY) + 1;
  const { perDay } = rules().week.duels;
  return { left: Math.max(0, days * perDay - used), next: day.endsAt < fight.ends_at ? day.endsAt : null };
}

const usedDuels = (db, week, characterId) => db.prepare('SELECT COUNT(*) AS count FROM guild_keeper_duels WHERE week = ? AND character_id = ?').bind(week, characterId).first();

const artOf = (side) => {
  const kind = kindOf(side.kind);
  return { art: `${side.kind}-${side.stage}`, size: kind.sizes[side.stage], play: keeperPlay(kind, side.stage), move: { fx: kind.move.fx, tones: kind.move.tones } };
};
const sideView = (side) => ({ name: calledOf(side), guild: side.guild, tag: side.tag, wild: side.wild, won: side.won, ...artOf(side) });

// What a move brought in short words: how much, and what it leaves on the other. Of the
// Nocna straż too (guild-keeper-night.js).
export function keeperEffects(act, amount) {
  const { fight } = words();
  const state = { stun: fight.stunned, burn: fight.burning, shield: fight.shielded }[act];
  return [amount > 0 && filled(act === 'heal' ? fight.healed : fight.damage, { amount: numberText(amount) }), state].filter(Boolean);
}

// The turns of a fight in words, each with both sides' HP after it: the name of the blow or
// of the kind's own move, a line of it and what it brought.
function turnsView({ sides, turns }) {
  return turns.map(({ side, act, amount, left }) => {
    const kind = kindOf(sides[side].kind);
    const { name: title, line } = act === 'hit' ? kind.blow : kind.move;
    return { side, act, amount, left, title, text: filled(line, { name: calledOf(sides[side]) }), effects: keeperEffects(act, amount) };
  });
}

// The week for the guild's page: the rival while it is known, the duels won and
// left, the last result till the next draw, and the character's chests.
export async function keeperWeekView(db, guildId, characterId, now) {
  const week = keeperWeek(now);
  const [found, { results: chests }] = await Promise.all([
    newestFight(db, guildId),
    db.prepare('SELECT week, won FROM guild_keeper_chests WHERE character_id = ? AND opened_at IS NULL ORDER BY week').bind(characterId).all(),
  ]);
  const chest = chests.length ? { week: chests[0].week, won: Boolean(chests[0].won), count: chests.length } : null;
  if (!found) return { state: 'before', startsAt: now < week.startsAt ? week.startsAt : null, chest };
  const { fight, own } = found;
  if (fight.ended_at !== null) {
    const result = JSON.parse(fight.result);
    const [mine, other] = own === 0 ? result.sides : [...result.sides].reverse();
    return { state: 'after', startsAt: now < week.startsAt ? week.startsAt : null, won: result.winner === own, own: sideView(mine), other: sideView(other), chest };
  }
  const [sides, used] = await Promise.all([sidesOf(db, fight, now), usedDuels(db, fight.week, characterId)]);
  const [mine, other] = own === 0 ? sides : [...sides].reverse();
  return { state: 'on', endsAt: fight.ends_at, own: sideView(mine), other: sideView(other), duels: duelsLeft(fight, used.count, now), chest };
}

// Whether the character has a duel left today, or a chest to open (keeperTodo).
export async function keeperWeekWaits(db, guildId, characterId, now) {
  if (await db.prepare('SELECT 1 FROM guild_keeper_chests WHERE character_id = ? AND opened_at IS NULL LIMIT 1').bind(characterId).first()) return true;
  const found = await newestFight(db, guildId);
  if (!found || found.fight.ended_at !== null || now >= found.fight.ends_at) return false;
  return duelsLeft(found.fight, (await usedDuels(db, found.fight.week, characterId)).count, now).left > 0;
}

// The guild's last fight to watch, its own side on the left, or null.
export async function lastKeeperFight(db, guildId) {
  const found = await newestFight(db, guildId);
  if (!found || found.fight.ended_at === null) return null;
  const { fight, own } = found;
  const result = JSON.parse(fight.result);
  const turned = own === 0 ? result : { ...result, winner: 1 - result.winner, sides: [...result.sides].reverse(), turns: result.turns.map((turn) => ({ ...turn, side: 1 - turn.side, left: [...turn.left].reverse() })) };
  return { won: turned.winner === 0, sides: turned.sides.map((side) => ({ ...sideView(side), hp: side.hp })), turns: turnsView(turned) };
}

// --- A member's duel and its chest ---------------------------------------------------

// Whom a character duels: of the rival guild's members (of any other guild's, with a
// wild rival or one that is gone since) in the game in the last days, the nearest in level
// it has not met this week; those out of the game, then those met already, only when there
// is nobody else.
async function rivalFor(db, fight, own, row, now) {
  const [ownId, rivalId] = own === 0 ? [fight.guild_id, fight.rival_id] : [fight.rival_id, fight.guild_id];
  const among = (guilds, id) =>
    db
      .prepare(
        `SELECT c.* FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
         WHERE ${guilds}
         ORDER BY EXISTS (SELECT 1 FROM guild_keeper_duels d WHERE d.week = ?2 AND d.character_id = ?3 AND d.rival_id = c.id), COALESCE(u.seen_at, 0) < ?4,
           ABS(c.level - ?5) + ABS(c.class_level - ?6), c.id LIMIT 1`,
      )
      .bind(id, fight.week, row.id, activeSince(now), row.level, row.class_level)
      .first();
  return (rivalId !== null && (await among('m.guild_id = ?1', rivalId))) || among('m.guild_id <> ?1', ownId);
}

// A duel of the character for its guild: the fight to watch, its words and
// whether it was won.
export async function duelForKeeper(db, row, guildId, now) {
  const found = await newestFight(db, guildId);
  if (!found || found.fight.ended_at !== null || now >= found.fight.ends_at) throw new ApiError(409, 'no_fight', errors().noFight);
  const { fight, own } = found;
  const used = await usedDuels(db, fight.week, row.id);
  const { left } = duelsLeft(fight, used.count, now);
  if (left < 1) throw new ApiError(409, 'no_duels', errors().noDuels);
  const rival = await rivalFor(db, fight, own, row, now);
  if (!rival) throw new ApiError(409, 'no_rival', errors().noRival);
  const fighters = await fightersOf(db, [row, rival]);
  const duel = arenaDuel({ attacker: fighters.get(row.id), defender: fighters.get(rival.id), seed: newSeed() }, content());
  const won = duel.result === 'win';
  await atomically(
    db,
    [
      assertion(db, '(SELECT COUNT(*) FROM guild_keeper_duels WHERE week = ? AND character_id = ?) = ?', [fight.week, row.id, used.count]),
      assertion(db, 'EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)', [row.id, guildId]),
      db.prepare('INSERT INTO guild_keeper_duels (week, guild_id, character_id, rival_id, won, at) VALUES (?, ?, ?, ?, ?, ?)').bind(fight.week, guildId, row.id, rival.id, won ? 1 : 0, now),
      ...featGains(db, row.id, { keeperDuels: won ? 1 : 0 }),
    ],
    () => new ApiError(409, 'changed', errors().changed),
  );
  const text = filled({ win: words().duelWon, loss: words().duelLost, draw: words().duelDraw }[duel.result], { name: rival.name });
  return { result: duel.result, name: rival.name, fight: duel.fight, text };
}

// The oldest chest of the character opened: what was in it, or null.
export async function openKeeperChest(db, row, now) {
  const chest = await db.prepare('SELECT week, won FROM guild_keeper_chests WHERE character_id = ? AND opened_at IS NULL ORDER BY week LIMIT 1').bind(row.id).first();
  if (!chest) return null;
  const { goldPerLevel, timePoints, systemPoints } = rules().week.chests[chest.won ? 'won' : 'lost'];
  const reward = { gold: goldPerLevel * row.level, timePoints, systemPoints };
  await atomically(
    db,
    [
      assertion(db, '(SELECT opened_at FROM guild_keeper_chests WHERE character_id = ? AND week = ?) IS NULL', [row.id, chest.week]),
      db.prepare('UPDATE guild_keeper_chests SET opened_at = ? WHERE character_id = ? AND week = ?').bind(now, row.id, chest.week),
      db
        .prepare('UPDATE characters SET gold = gold + ?, time_points = time_points + ?, system_points = system_points + ?, version = version + 1 WHERE id = ?')
        .bind(reward.gold, reward.timePoints, reward.systemPoints, row.id),
      ...featGains(db, row.id, { keeperWins: chest.won ? 1 : 0 }),
    ],
    () => new ApiError(409, 'changed', errors().changed),
  );
  return { won: Boolean(chest.won), ...reward };
}
