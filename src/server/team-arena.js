// The Arena drużynowa (#233; the author, 10.12.2026: „moduł Areny
// drużynowej, w której gracz walczy z innymi graczami wraz z posiadanymi
// towarzyszami. To da więcej sensu istnienia modułowi towarzyszy.”), a part
// of the Arena in the Osada beside its duels (pvp-arena.js) and its Karty
// (card-arena.js), where ARENA and TEAM_ARENA are on, from the Arena's
// level. As the duels, asynchronous: the player picks one of three teams, of
// a character of its own league (arena-rivals.js), a near level and a similar
// team rating, and fights it at once, the rival's
// team defending itself as it is saved now, and only the two team ratings
// move. A team is the character with the companions who go on its
// explorations (teamCompanions in the engine, at most two); only a character
// with one at least fights here or is offered as a rival. Five fights a day,
// rivals drawn again "Losuj innych", the week's table in leagues by the class
// level, as the duels' (arena-leagues.js), with its rewards (the duels' at
// rewards.share), the monthly season, and the last defences with their
// playbacks, each in tables of its own (0202_team_arena.sql), by the rules of
// data/settlement.json (arena.teams). A team fight counts for no quest of the
// narrator's ("Stocz … pojedynków na Arenie") and no achievement of the
// duels.

import {
  arenaDay,
  arenaRules,
  arenaSeason,
  arenaWeek,
  classNameOf,
  companionAt,
  companionFormId,
  companionClassName,
  defenderFight,
  drawRivals,
  fightOdds,
  fightsLeft,
  ratingChanges,
  ratingStakes,
  rerollsLeft,
  seasonFactor,
  seriesRival,
  teamArenaContent,
  teamArenaReward,
  teamArenaRewardTiers,
  teamArenaRules,
  teamBattle,
  teamCompanions,
} from '../engine/index.js';
import { closingStatements, dueStatement, frozenByClass, frozenShare, hourly, leagueReads, leagueTable, leagueWords, standingOf, weekBinds, weekSet } from './arena-leagues.js';
import { claimedItem, claimedReward, goldOfFight, goldStatements, itemInserts, purseAfter, rewardView, winNumbers } from './arena-rewards.js';
import { betterDraw, nearest, outgrown, rivalCandidates } from './arena-rivals.js';
import { featGains } from './achievements.js';
import { assertion, atomically } from './atomic.js';
import { characterView, engineCharacter, loadCharacter, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { teamArenaOn } from './features.js';
import { trialProgress } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { rowUnlocked } from './kept.js';
import { fighterOf } from './pvp-arena.js';
import { ownerLevels, requireOpen } from './settlement.js';

const DAY = 24 * 60 * 60 * 1000;
const rules = () => teamArenaRules(content());
// The game's data as the duels' helpers read the Arena drużynowa's own
// numbers from it (teamArenaContent): its fights a day, rivals, rating and
// season.
const own = () => teamArenaContent(content());
const texts = () => rules().texts;
const unlockLevel = () => content().unlocksById.arena.level;
const newSeed = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
const changed = () => new ApiError(409, 'arena_changed', 'Arena zmieniła się w międzyczasie. Spróbuj jeszcze raz.');

// Whether the Arena has its Arena drużynowa: where ARENA and TEAM_ARENA are
// on and the data has its rules.
export const teamArenaHere = () => teamArenaOn() && Boolean(rules());

// The Arena drużynowa is there where it is on (teamArenaHere) and the Osada
// is open, from the Arena's level.
function requireTeamArena(row) {
  if (!teamArenaHere()) throw new ApiError(404, 'not_found', 'Areny drużynowej jeszcze nie ma.');
  requireOpen(row, 'arena');
  if (!rowUnlocked('arena', row)) throw new ApiError(403, 'locked', texts().locked.replace('{level}', String(unlockLevel())));
}

// The companions of a character's team (teamCompanions): of those hired in
// its Osada, those who go on its explorations, at most two.
const teamOf = (row) => teamCompanions(JSON.parse(row.settlement ?? '{}').companions ?? [], content());

// This week's key, the week of the table the fights go to.
const weekNow = (now) => arenaWeek(now, content()).key;

// A character the Arena drużynowa may offer as a rival to `row`'s: of
// another account, played or set aside, at the Arena's level at least, with
// a team (a companion who goes on its explorations), or on this `week`'s
// table (`arena_week`, its record's week) even without one, alone then: a
// character that fought this week may be challenged till the week's end,
// so none keeps its place by telling its companions to stay in the Kwatery.
const fairRival = (rival, row, week) =>
  rival.user_id !== row.user_id && ['player', 'aside'].includes(rival.role) && rowUnlocked('arena', rival) && (rival.arena_week === week || teamOf(rival).length > 0);

// SQL: whether the character `c` has a hired companion not told to stay in
// the Kwatery (teamOf), so a team. A broken or missing Osada has none.
const HAS_TEAM = `EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(c.settlement) THEN c.settlement ELSE '{}' END, '$.companions') j
  WHERE COALESCE(json_extract(j.value, '$.stays'), 0) = 0)`;

// Every request first catches up with time, in one batch, as the duels'
// (pvp-arena.js): the weeks gone by are frozen once for everyone and this
// week's leagues set (closingStatements), a new
// month moves the team ratings of the months before toward the start, the
// fights older than keepDays go.
// Gives whether a week closed or a season began.
const sweepNow = hourly();
async function catchUp(db, now) {
  const season = arenaSeason(now, content()).index;
  const { start } = rules().rating;
  const [{ results: seasons }, closing] = await Promise.all([
    db.prepare('SELECT DISTINCT season FROM team_arena_ratings WHERE season < ?').bind(season).all(),
    closingStatements(db, 'teams', now),
  ]);
  const moved = closing.length > 0 || seasons.length > 0;
  const old = sweepNow(now);
  if (!moved && !old) return false;
  await db.batch([
    ...closing,
    ...seasons.map(({ season: from }) =>
      db
        .prepare('UPDATE team_arena_ratings SET rating = ? + CAST(ROUND((rating - ?) * ?) AS INTEGER), season = ? WHERE season = ?')
        .bind(start, start, seasonFactor(season - from, own()), season, from),
    ),
    ...(old ? [db.prepare('DELETE FROM team_arena_fights WHERE created_at < ?').bind(now - rules().keepDays * DAY)] : []),
  ]);
  return moved;
}

// The statement that gives a character its record in the Arena drużynowa,
// with the start rating, unless it has one.
const recordStatement = (db, characterId, now) =>
  db.prepare('INSERT OR IGNORE INTO team_arena_ratings (character_id, rating, season) VALUES (?, ?, ?)').bind(characterId, rules().rating.start, arenaSeason(now, content()).index);

// The character's record, made at its first look.
async function recordOf(db, row, now) {
  const read = () => db.prepare('SELECT * FROM team_arena_ratings WHERE character_id = ?').bind(row.id);
  const kept = await read().first();
  if (kept) return kept;
  const [, record] = await db.batch([recordStatement(db, row.id, now), read()]);
  return record.results[0];
}

// The record once the Arena has caught up with time, both asked at once; the
// record again when a week closed or a season began meanwhile.
async function recordNow(db, row, now) {
  const [moved, record] = await Promise.all([catchUp(db, now), recordOf(db, row, now)]);
  return moved ? recordOf(db, row, now) : record;
}

// How far another character is as a rival of `row` now, its own league first
// (standingOf in arena-leagues.js).
const standingNow = (db, row, record, now) => standingOf(db, 'teams', arenaWeek(now, content()), row, record);

// The characters a rival is drawn from (arena-rivals.js): those fair to
// `row` in `week` (fairRival) of its own league and a near level, as the
// duels' (3413 A), the nearest to `rating` first.
const candidatesFor = (db, row, rating, seed, week, standing) =>
  rivalCandidates(db, { ratings: 'team_arena_ratings', start: rules().rating.start, pool: rules().rivals.pool, standing, who: `r.week IS ? OR ${HAS_TEAM}`, binds: [week] }, row, rating, seed);

// The rivals offered, as stored (ids), each read as it is now, with how far it
// is (`other`) where `standing` says; those no longer fair in `week` (without a
// team now and off its table, too) left out.
async function rivalsOf(db, row, record, week, standing = { sql: '0', binds: [] }) {
  const ids = JSON.parse(record.rivals ?? '[]');
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT c.*, COALESCE(r.rating, ?) AS arena_rating, r.week AS arena_week, ${standing.sql} AS other FROM characters c LEFT JOIN team_arena_ratings r ON r.character_id = c.id
       WHERE c.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(rules().rating.start, ...standing.binds, JSON.stringify(ids))
    .all();
  return results.filter((rival) => fairRival(rival, row, week)).sort((a, b) => b.arena_rating - a.arena_rating || a.id - b.id);
}

// The rivals offered at a look in `week`: those stored, or, while fewer
// than rivals.count of them are still fair and of the character's own league,
// new ones drawn around its rating, if there are better ones to offer, kept
// only over the record as read (as the duels').
async function offeredRivals(db, row, record, now) {
  const week = weekNow(now);
  const standing = await standingNow(db, row, record, now);
  const kept = await rivalsOf(db, row, record, week, standing);
  if (nearest(kept) >= rules().rivals.count) return { record, rivals: kept };
  const seed = newSeed();
  const drawn = drawRivals(await candidatesFor(db, row, record.rating, seed, week, standing), seed, own());
  if (!betterDraw(drawn, kept)) return { record, rivals: kept };
  const next = { ...record, rivals: JSON.stringify(drawn.map((one) => one.id)) };
  const saved = await db.prepare('UPDATE team_arena_ratings SET rivals = ? WHERE character_id = ? AND rivals = ?').bind(next.rivals, row.id, record.rivals).run();
  if (saved.meta.changes !== 1) {
    const stored = await db.prepare('SELECT * FROM team_arena_ratings WHERE character_id = ?').bind(row.id).first();
    if (stored) return { record: stored, rivals: await rivalsOf(db, row, stored, week) };
  }
  return { record: next, rivals: await rivalsOf(db, row, next, week) };
}

// A character's look and name as the Arena drużynowa shows it, for its
// bust: its class (its evolution's name), level, look, and the outfit or
// the look of evolution worn.
function characterLook(row) {
  const character = engineCharacter(row);
  return {
    id: row.id,
    name: row.name,
    classId: row.class_id,
    className: classNameOf(character, content()),
    level: row.level,
    appearance: row.appearance,
    skin: character.skin,
    evolution: row.evolution ?? null,
    outfit: character.outfit ?? null,
    form: character.form ?? null,
  };
}

// The companions of a character's team as the Arena drużynowa shows them:
// each one's name, look and class (its form's name at the character's
// class level, companionClassName).
const companionsView = (row) =>
  teamOf(row).map((companion) => ({
    name: companion.name,
    classId: companion.classId,
    className: companionClassName(companionAt(companion, ownerLevels(row), content()), content()).name,
    appearance: companion.appearance,
    // Its form, for its look (#371).
    form: companionFormId(companion, ownerLevels(row), content()),
  }));

// A rival as the Arena drużynowa shows it: its character's look, its team
// rating and companions, and what a win, a loss and a draw with it would
// bring the character's rating.
const rivalView = (rival, rating) => ({
  ...characterLook(rival),
  rating: rival.arena_rating,
  companions: companionsView(rival),
  stakes: ratingStakes(rating, rival.arena_rating, own()),
});

// A fight's result from its defender's side: a rival's win is a lost defence.
const DEFENDER = { win: 'loss', loss: 'win', draw: 'draw' };

// What a defence is told by (defenceView): the fight's row and its
// attacker's character.
const DEFENCE_COLUMNS = 'f.id, f.created_at, f.result, f.defender_change, f.defender_rating, f.fight IS NOT NULL AS replay, c.name, c.class_id, c.level, c.evolution, c.appearance';

// A defence as its defender sees it, as the duels' (pvp-arena.js).
const defenceView = (fight) => ({
  id: fight.id,
  at: fight.created_at,
  name: fight.name,
  classId: fight.class_id,
  className: classNameOf({ classId: fight.class_id, evolution: fight.evolution, appearance: fight.appearance }, content()),
  level: fight.level,
  result: DEFENDER[fight.result],
  change: fight.defender_change,
  rating: fight.defender_rating,
  replay: Boolean(fight.replay),
});

// The character's last defences, the newest first, at most defences.shown
// of those kept; those since the last visit `unseen`, and seen once shown
// (as the duels').
async function recentDefences(db, row, record) {
  const { results } = await db
    .prepare(`SELECT ${DEFENCE_COLUMNS} FROM team_arena_fights f JOIN characters c ON c.id = f.attacker_id WHERE f.defender_id = ? ORDER BY f.id DESC LIMIT ?`)
    .bind(row.id, rules().defences.shown)
    .all();
  if (results.length > 0 && results[0].id > record.seen_id) {
    await db.prepare('UPDATE team_arena_ratings SET seen_id = MAX(seen_id, ?) WHERE character_id = ?').bind(results[0].id, row.id).run();
  }
  return results.map((fight) => ({ ...defenceView(fight), unseen: fight.id > record.seen_id }));
}

// The Arena drużynowa for the page, in the shape of the duels' (arenaView
// in pvp-arena.js): the character's team rating, its league and place in it
// on this week's table, the fights left today, its team, the rivals offered
// with theirs and the draws left today, its last fight with its log, its last
// defences (at a look), this week's table of its league (leagueTable), the
// rewards of the places in it (none while its class levels have no league) and those
// waiting, the season's end, the numbers of the rules and the words.
async function teamArenaView(db, player, record, rivals, now, defences = null) {
  const { row } = player;
  const arena = arenaRules(content());
  const teams = rules();
  const week = arenaWeek(now, content());
  const [all, floors, due] = await db.batch([...leagueReads(db, 'teams', week), dueStatement(db, 'teams', row.id)]);
  const { place, league, share, table } = await leagueTable(db, 'teams', week, { row, record, size: teams.table.size }, [all, floors]);
  const last = record.last_fight ? JSON.parse(record.last_fight) : null;
  const season = arenaSeason(now, content());
  return {
    rating: record.rating,
    place,
    league,
    fights: { left: fightsLeft(record, now, own()), perDay: teams.fightsPerDay, endsAt: arenaDay(now, content()).endsAt },
    team: { character: characterLook(row), companions: companionsView(row) },
    rivals: rivals.map((rival) => rivalView(rival, record.rating)),
    rerolls: { left: rerollsLeft(record, now, own()), perDay: teams.rivals.rerollsPerDay },
    last,
    defences,
    table,
    rewards: {
      league: table.league?.number ?? null,
      tiers: table.league ? teamArenaRewardTiers(row.level, content(), share, table.league.byClass).map(rewardView) : [],
      due: due.results.map((frozen) => ({ week: frozen.week, place: frozen.place, league: frozen.league ?? null, ...rewardView(teamArenaReward(frozen.place, row.level, content(), frozenShare(frozen), frozenByClass(frozen))) })),
    },
    season: { endsAt: season.endsAt },
    // The numbers the rules name, with how many fight beside the character at
    // most.
    numbers: {
      perDay: teams.fightsPerDay,
      rerolls: teams.rivals.rerollsPerDay,
      most: content().balance.parties.size - 1,
      start: teams.rating.start,
      share: Math.round(teams.season.share * 100),
      ...winNumbers(row),
    },
    texts: { ...teams.texts, ...leagueWords(table.league) },
    now,
  };
}

// The Arena drużynowa for the Arena's look (pvp-arena.js): its tab's and
// the week's table's words and the weeks whose rewards wait, once it caught
// up with time; null where the Arena has none.
export async function teamArenaBrief(db, row, now) {
  if (!teamArenaHere()) return null;
  const waiting = () => db.prepare('SELECT COUNT(*) AS count FROM team_arena_weeks WHERE character_id = ? AND claimed_at IS NULL').bind(row.id).first();
  const [moved, asked] = await Promise.all([catchUp(db, now), waiting()]);
  const due = moved ? await waiting() : asked;
  const words = texts();
  return { due: due?.count ?? 0, texts: { tab: words.tab, board: words.board, duels: words.boardDuels } };
}

// GET /api/settlement/arena/teams: the Arena drużynowa at a look, with the
// last defences, those since the look before marked; rivals are drawn when
// fewer than rivals.count wait.
export async function getTeamArena(context) {
  const { player } = await requirePlayer(context);
  requireTeamArena(player.row);
  const db = context.env.DB;
  const now = context.now;
  const record = await recordNow(db, player.row, now);
  const [offered, defences] = await Promise.all([offeredRivals(db, player.row, record, now), recentDefences(db, player.row, record)]);
  return json({ arena: await teamArenaView(db, player, offered.record, offered.rivals, now, defences) });
}

// A team as it is saved: its character as the duels' fighter (fighterOf)
// and the companions who fight beside it (teamOf).
const teamFighterOf = (player) => ({ ...fighterOf(player), companions: teamOf(player.row) });

// The team of those offered (`record`'s) the next fight of „Walcz {count}
// razy” goes to, as the duels' (seriesPick in pvp-arena.js, #322): each as
// it is saved now, its chances counted in rivals.seriesSamples battles
// without their logs, with seeds of the two characters, and what each
// result with it brings the team rating; the one seriesRival picks, with
// its character, or null with none left.
async function seriesPick(db, player, record, week) {
  const attacker = teamFighterOf(player);
  const { seriesSamples } = rules().rivals;
  const offered = await rivalsOf(db, player.row, record, week);
  const loaded = await Promise.all(offered.map((rival) => loadCharacter(db, rival.id)));
  const rivals = offered.flatMap((rival, index) => {
    const character = loaded[index];
    if (!character) return [];
    const defender = teamFighterOf(character);
    const odds = fightOdds((seed) => teamBattle({ attacker, defender, seed }, content(), { record: false }).result, seriesSamples, `team-arena-odds:${player.row.id}:${rival.id}`);
    return [{ id: rival.id, level: rival.level, odds, stakes: ratingStakes(record.rating, rival.arena_rating, own()), character }];
  });
  return seriesRival(rivals);
}

// POST /api/settlement/arena/teams/fight { rivalId }: one of today's fights
// with one of the teams offered; { pick: 'best' } instead of a rivalId, a
// fight after the first of „Walcz {count} razy”, with the team seriesPick
// picks (#322). Saved in one batch over the record as read, as the duels'
// (arenaFight in pvp-arena.js): the battle and both ratings' moves, the
// fight with its log for the defender, the day's count, this week's table
// and new rivals around the new rating. Refused while the character has no
// team. Gives the fight, with its log, and the Arena drużynowa after it.
export async function teamArenaFight(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireTeamArena(row);
  const now = context.now;
  const body = await readJson(context.request);
  const db = context.env.DB;
  const record = await recordNow(db, row, now);
  if (teamOf(row).length === 0) throw new ApiError(409, 'no_team', texts().noTeam);
  if (fightsLeft(record, now, own()) <= 0) throw new ApiError(409, 'used', texts().used);
  const week = weekNow(now);
  const picked = body.pick === 'best' ? await seriesPick(db, player, record, week) : null;
  const rivalId = picked ? picked.id : Number(body.rivalId);
  if (!Number.isInteger(rivalId) || !JSON.parse(record.rivals).includes(rivalId)) throw new ApiError(409, 'gone', texts().gone);
  const rival = picked ? picked.character : await loadCharacter(db, rivalId);
  const standing = await standingNow(db, row, record, now);
  const rivalRecord = await db
    .prepare(`SELECT r.rating, r.week, ${standing.sql} AS other FROM characters c LEFT JOIN team_arena_ratings r ON r.character_id = c.id WHERE c.id = ?`)
    .bind(...standing.binds, rivalId)
    .first();
  if (!rival || !fairRival({ ...rival.row, arena_week: rivalRecord?.week }, row, week)) throw new ApiError(409, 'gone', texts().gone);

  const seed = newSeed();
  const battle = teamBattle({ attacker: teamFighterOf(player), defender: teamFighterOf(rival), seed }, content());
  const before = { attacker: record.rating, defender: rivalRecord?.rating ?? rules().rating.start };
  const changes = ratingChanges(before.attacker, before.defender, battle.result, own());
  const after = { attacker: before.attacker + changes.attacker, defender: before.defender + changes.defender };
  const candidates = await candidatesFor(db, row, after.attacker, seed, week, standing);
  if (outgrown(rivalRecord?.other, candidates, rules().rivals.count)) throw new ApiError(409, 'gone', texts().gone);
  const next = drawRivals(candidates, seed, own(), [rivalId]).map((one) => one.id);
  const today = arenaDay(now, content()).key;
  const { floor } = rules().rating;
  const look = characterLook(rival.row);
  const gold = goldOfFight(row, battle.result === 'win');
  const last = {
    at: now,
    rival: { id: rivalId, name: look.name, classId: look.classId, className: look.className, level: look.level, companions: companionsView(rival.row) },
    result: battle.result,
    limit: battle.limit,
    before: before.attacker,
    after: after.attacker,
    change: changes.attacker,
    gold,
    fight: battle.fight,
  };
  const ratingNow = '(SELECT rating FROM team_arena_ratings WHERE character_id = ?)';
  await atomically(
    db,
    [
      assertion(db, "(SELECT COALESCE(day, '') || ':' || fights || ':' || rivals FROM team_arena_ratings WHERE character_id = ?) = ?", [
        row.id,
        `${record.day ?? ''}:${record.fights}:${record.rivals}`,
      ]),
      assertion(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM team_arena_weeks WHERE week = ?)', [rivalId, week]),
      recordStatement(db, rivalId, now),
      db
        .prepare(
          `UPDATE team_arena_ratings SET rating = MAX(?, rating + ?), fights = CASE WHEN day = ? THEN fights + 1 ELSE 1 END, day = ?, ${weekSet('teams')}, week = ?, rivals = ?,
             last_fight = json_set(?, '$.before', rating, '$.after', MAX(?, rating + ?), '$.change', MAX(?, rating + ?) - rating)
           WHERE character_id = ?`,
        )
        .bind(floor, changes.attacker, today, today, ...weekBinds('teams', week, row), week, JSON.stringify(next), JSON.stringify(last), floor, changes.attacker, floor, changes.attacker, row.id),
      db.prepare('UPDATE team_arena_ratings SET rating = MAX(?, rating + ?) WHERE character_id = ?').bind(floor, changes.defender, rivalId),
      db
        .prepare(
          `INSERT INTO team_arena_fights (attacker_id, defender_id, created_at, result, attacker_change, defender_change, attacker_rating, defender_rating, seed, fight)
           VALUES (?, ?, ?, ?, ?, ?, ${ratingNow}, ${ratingNow}, ?, ?)`,
        )
        .bind(row.id, rivalId, now, battle.result, changes.attacker, changes.defender, row.id, rivalId, seed, JSON.stringify(battle.fight)),
      // A trial of the Próby Gildii (guild-trials.js), whatever the result, and the
      // guild's bet with the Czart (guild-bet.js) when it is won.
      ...trialProgress(db, row.id, { arenaFights: 1, arenaWins: battle.result === 'win' ? 1 : 0 }, now),
      // Among the character's feats (achievements.js) one won.
      ...featGains(db, row.id, { teamWins: battle.result === 'win' ? 1 : 0 }),
      ...goldStatements(db, row, gold),
    ],
    changed,
  );
  const [saved, purse] = await Promise.all([recordOf(db, row, now), purseAfter(db, row, gold, now)]);
  return json({ fight: JSON.parse(saved.last_fight), arena: await teamArenaView(db, player, saved, await rivalsOf(db, row, saved, week), now), ...purse });
}

// POST /api/settlement/arena/teams/reroll: other teams instead of those
// offered ("Losuj innych"), rivals.rerollsPerDay times a Polish day,
// without using up a fight, as the duels' (rerollArenaRivals). Refused,
// as a fight is, while the character has no team. Gives the Arena
// drużynowa after it.
export async function rerollTeamArena(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireTeamArena(row);
  const db = context.env.DB;
  const now = context.now;
  const record = await recordNow(db, row, now);
  if (teamOf(row).length === 0) throw new ApiError(409, 'no_team', texts().noTeam);
  if (rerollsLeft(record, now, own()) <= 0) throw new ApiError(409, 'no_rerolls', texts().rerollsUsed);
  const offered = JSON.parse(record.rivals);
  const seed = newSeed();
  const week = weekNow(now);
  const drawn = drawRivals(await candidatesFor(db, row, record.rating, seed, week, await standingNow(db, row, record, now)), seed, own(), offered).map((one) => one.id);
  if (drawn.every((id) => offered.includes(id))) throw new ApiError(409, 'no_others', texts().noOthers);
  const today = arenaDay(now, content()).key;
  await atomically(
    db,
    [
      assertion(db, "(SELECT COALESCE(reroll_day, '') || ':' || rerolls || ':' || rivals FROM team_arena_ratings WHERE character_id = ?) = ?", [
        row.id,
        `${record.reroll_day ?? ''}:${record.rerolls}:${record.rivals}`,
      ]),
      db
        .prepare('UPDATE team_arena_ratings SET rivals = ?, rerolls = CASE WHEN reroll_day = ? THEN rerolls + 1 ELSE 1 END, reroll_day = ? WHERE character_id = ?')
        .bind(JSON.stringify(drawn), today, today, row.id),
    ],
    changed,
  );
  const saved = await recordOf(db, row, now);
  return json({ arena: await teamArenaView(db, player, saved, await rivalsOf(db, row, saved, week), now) });
}

// GET /api/settlement/arena/teams/defences/:id: one of the character's
// defences with its log, for the playback, from the defender's side
// (defenderFight), only the defender's own and only while it is kept.
export async function getTeamArenaDefence(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireTeamArena(row);
  const id = Number(context.params.id);
  const missing = () => new ApiError(404, 'no_replay', texts().noReplay);
  if (!Number.isSafeInteger(id)) throw missing();
  const db = context.env.DB;
  await catchUp(db, context.now);
  const fight = await db
    .prepare(`SELECT ${DEFENCE_COLUMNS}, f.fight FROM team_arena_fights f JOIN characters c ON c.id = f.attacker_id WHERE f.id = ? AND f.defender_id = ?`)
    .bind(id, row.id)
    .first();
  if (!fight?.fight) throw missing();
  return json({ defence: { ...defenceView(fight), fight: defenderFight(JSON.parse(fight.fight)) } });
}

// POST /api/settlement/arena/teams/claim { week }: the reward of the
// character's place on a frozen week's table, once: its Punkty Systemu (its
// league's share) and the gold for its level now (teamArenaReward), and the
// podium's item into the bag (arena-rewards.js).
export async function claimTeamArenaReward(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireTeamArena(row);
  const body = await readJson(context.request);
  const week = String(body.week ?? '');
  const db = context.env.DB;
  const now = context.now;
  await catchUp(db, now);
  const frozen = await dueStatement(db, 'teams', row.id, week).first();
  if (!frozen) throw new ApiError(409, 'no_reward', texts().noReward);
  const reward = teamArenaReward(frozen.place, row.level, content(), frozenShare(frozen), frozenByClass(frozen));
  const item = claimedItem(player, reward, `${row.id}:team-arena:${week}`, now);
  const gone = () => new ApiError(409, 'no_reward', texts().noReward);
  await atomically(
    db,
    [
      assertion(db, '(SELECT claimed_at FROM team_arena_weeks WHERE character_id = ? AND week = ?) IS NULL', [row.id, week]),
      db.prepare('UPDATE team_arena_weeks SET claimed_at = ? WHERE character_id = ? AND week = ?').bind(now, row.id, week),
      db.prepare('UPDATE characters SET gold = gold + ?, system_points = system_points + ?, version = version + 1 WHERE id = ?').bind(reward.gold, reward.systemPoints, row.id),
      ...itemInserts(db, row, item, now),
    ],
    gone,
  );
  const after = await loadPlayer(db, session.userId);
  const record = await recordOf(db, after.row, now);
  return json({
    reward: { week, place: frozen.place, ...claimedReward(after, reward, item, texts().claimed) },
    arena: await teamArenaView(db, after, record, await rivalsOf(db, after.row, record, weekNow(now)), now),
    character: characterView(after, now),
  });
}
