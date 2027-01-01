// The Arena in the Osada (data/settlement.json, arena; src/engine/pvp-arena.js;
// the author, 10.11.2026: „Musimy zacząć też pracować nad Areną PvP, bo
// rośnie baza graczy”, after a player's „Więcej rywalizacji między
// graczami”; his choice 762 A), only where ARENA is on (features.js), from
// the arena unlock's character level (unlocks.json), in the Osada.
//
// Asynchronous: the player never waits for the rival. Five fights a Polish
// day: the player picks one of three rivals of its own league
// (arena-rivals.js), a near level and a similar rating (other
// accounts' characters, played or set aside, at the Arena's level at least)
// and fights the rival's character as it is saved now, with the result and
// its log at once. A few times a day it may draw other rivals instead
// ("Losuj innych", 874), from the same pool around its rating. Nothing of
// either character changes but its rating; the rival's character defends
// itself, and at the Arena its player sees its last defences, who
// challenged it, how it went and how its rating moved, those since its last
// visit marked new, and watches each from its own side (875).
// Like the Bestia Gildii's attacks, a fight goes in whatever the character
// is doing (an exploration too: it changes nothing of the character, and
// the gear it fights with is the one the exploration keeps).
//
// The week's table holds the characters that fought that week, in leagues
// of fifty class levels (arena-leagues.js; four equal ones from 1707 B to
// 0.8.64, by the characters' levels until Monday 4.01.2027),
// each by rating; the first request of the Arena in a new week freezes the
// weeks gone by once for everyone (arena_weeks, as the guilds' Sława,
// guild-fame.js), and each place in a league there brings its reward,
// claimed once with "Odbierz",
// however late. The first request of a new season, from a month's first
// Monday (duelSeason), moves every rating back to the start (1708 A;
// before, halfway, from the 1st of the month). Every request of the Arena
// catches up so before anything else (catchUp). A fight is one
// batch that holds only while the attacker's record is as read
// (atomic.js), so two taps make one fight, as a draw of other rivals is;
// the rival's rating moves by what the fight changed, also if another
// fight moved it meanwhile. Tables: migrations/0107_pvp_arena.sql,
// 0109_arena_rerolls_and_defences.sql, 0204_arena_leagues.sql,
// 0293_arena_leagues.sql and 0385_arena_class_leagues.sql.

import {
  arenaDay,
  arenaDuel,
  arenaReward,
  arenaRewardTiers,
  arenaRules,
  arenaWeek,
  classNameOf,
  dealtKinds,
  defenderFight,
  drawRivals,
  duelSeason,
  fightOdds,
  fightsLeft,
  playerCombatant,
  ratingChanges,
  ratingStakes,
  rerollsLeft,
  seasonFactor,
  seriesRival,
} from '../engine/index.js';
import { assertion, atomically } from './atomic.js';
import { featGains } from './achievements.js';
import { closingStatements, dueStatement, frozenByClass, frozenShare, hourly, leagueReads, leagueTable, leagueWords, standingOf, weekBinds, weekSet } from './arena-leagues.js';
import { claimedItem, claimedReward, goldOfFight, goldStatements, itemInserts, purseAfter, rewardView, winNumbers } from './arena-rewards.js';
import { betterDraw, nearest, outgrown, rivalCandidates } from './arena-rivals.js';
import { cardArenaBrief } from './card-arena.js';
import { characterView, engineCharacter, equippedItems, fightStats, loadCharacter, loadPlayer, questStatements, requirePlayer } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { arenaOn } from './features.js';
import { trialProgress } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { rowUnlocked } from './kept.js';
import { requireOpen } from './settlement.js';
import { teamArenaBrief } from './team-arena.js';

const DAY = 24 * 60 * 60 * 1000;
const rules = () => arenaRules(content());
const texts = () => rules().texts;
const unlockLevel = () => content().unlocksById.arena.level;
const newSeed = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
const changed = () => new ApiError(409, 'arena_changed', 'Arena zmieniła się w międzyczasie. Spróbuj jeszcze raz.');

// The Arena is there where ARENA is on and the Osada is open, from its
// unlock's level.
function requireArena(row) {
  if (!arenaOn() || !rules()) throw new ApiError(404, 'not_found', 'Areny jeszcze nie ma.');
  requireOpen(row, 'arena');
  if (!rowUnlocked('arena', row)) throw new ApiError(403, 'locked', texts().locked.replace('{level}', String(unlockLevel())));
}

// A character the Arena may offer as a rival to `row`'s: of another
// account, played or set aside, at the Arena's level at least.
const fairRival = (rival, row) => rival.user_id !== row.user_id && ['player', 'aside'].includes(rival.role) && rowUnlocked('arena', rival);

// Every request of the Arena first catches up with time, in one batch: the
// weeks gone by are frozen, once for everyone, with the league, place and
// rating of each character that fought in them, and this week's leagues set
// (closingStatements, arena-leagues.js; a record's `week` is the last one it
// fought, and no character fights in a new week before this has run); a new
// season moves the ratings of the seasons before toward the start
// (seasonFactor, the same rounding as seasonRating), after the freeze, so a
// week is frozen on the ratings it was fought for; the fights older than
// keepDays go.
// Gives whether a week closed or a season began.
const sweepNow = hourly();
async function catchUp(db, now) {
  const season = duelSeason(now, content()).index;
  const { start } = rules().rating;
  const [{ results: seasons }, closing] = await Promise.all([
    db.prepare('SELECT DISTINCT season FROM arena_ratings WHERE season < ?').bind(season).all(),
    closingStatements(db, 'duels', now),
  ]);
  const moved = closing.length > 0 || seasons.length > 0;
  const old = sweepNow(now);
  if (!moved && !old) return false;
  await db.batch([
    ...closing,
    ...seasons.map(({ season: from }) =>
      db
        .prepare('UPDATE arena_ratings SET rating = ? + CAST(ROUND((rating - ?) * ?) AS INTEGER), season = ? WHERE season = ?')
        .bind(start, start, seasonFactor(season - from, content()), season, from),
    ),
    ...(old ? [db.prepare('DELETE FROM arena_fights WHERE created_at < ?').bind(now - rules().keepDays * DAY)] : []),
  ]);
  return moved;
}

// The statement that gives a character its record in the Arena, with the
// start rating, unless it has one.
const recordStatement = (db, characterId, now) =>
  db.prepare('INSERT OR IGNORE INTO arena_ratings (character_id, rating, season) VALUES (?, ?, ?)').bind(characterId, rules().rating.start, duelSeason(now, content()).index);

// The character's record, made at its first look at the Arena.
async function recordOf(db, row, now) {
  const read = () => db.prepare('SELECT * FROM arena_ratings WHERE character_id = ?').bind(row.id);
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
const standingNow = (db, row, record, now) => standingOf(db, 'duels', arenaWeek(now, content()), row, record);

// The characters a rival is drawn from (arena-rivals.js): those fair to
// `row` (fairRival) of its own league and a near level, the nearest to
// `rating` first.
const candidatesFor = (db, row, rating, seed, standing) => rivalCandidates(db, { ratings: 'arena_ratings', start: rules().rating.start, pool: rules().rivals.pool, standing }, row, rating, seed);

// The rivals offered, as stored (ids), each read as it is now, with how far it
// is (`other`) where `standing` says; those no longer fair left out.
async function rivalsOf(db, row, record, standing = { sql: '0', binds: [] }) {
  const ids = JSON.parse(record.rivals ?? '[]');
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT c.*, COALESCE(r.rating, ?) AS arena_rating, ${standing.sql} AS other FROM characters c LEFT JOIN arena_ratings r ON r.character_id = c.id WHERE c.id IN (SELECT value FROM json_each(?))`)
    .bind(rules().rating.start, ...standing.binds, JSON.stringify(ids))
    .all();
  return results.filter((rival) => fairRival(rival, row)).sort((a, b) => b.arena_rating - a.arena_rating || a.id - b.id);
}

// The rivals offered at a look at the Arena: those stored, or, while fewer
// than rivals.count of them are still fair and of the character's own league,
// new ones drawn around its rating, if there are better ones to offer
// (betterDraw), kept only over the record as read. When another
// look drew first (two tabs, or a look still on its way), its draw is the
// one kept, so the one shown (11.11.2026: else rivals not stored were shown,
// and each "Walcz" on them was refused).
async function offeredRivals(db, row, record, now) {
  const standing = await standingNow(db, row, record, now);
  const kept = await rivalsOf(db, row, record, standing);
  if (nearest(kept) >= rules().rivals.count) return { record, rivals: kept };
  const seed = newSeed();
  const drawn = drawRivals(await candidatesFor(db, row, record.rating, seed, standing), seed, content());
  if (!betterDraw(drawn, kept)) return { record, rivals: kept };
  const next = { ...record, rivals: JSON.stringify(drawn.map((one) => one.id)) };
  const saved = await db.prepare('UPDATE arena_ratings SET rivals = ? WHERE character_id = ? AND rivals = ?').bind(next.rivals, row.id, record.rivals).run();
  if (saved.meta.changes !== 1) {
    const stored = await db.prepare('SELECT * FROM arena_ratings WHERE character_id = ?').bind(row.id).first();
    if (stored) return { record: stored, rivals: await rivalsOf(db, row, stored) };
  }
  return { record: next, rivals: await rivalsOf(db, row, next) };
}

// A rival as the Arena shows it: its name, class (its evolution's name),
// level, look and rating, what a win, a loss and a draw with it would
// bring the character's rating, and what it deals (`dealt`, rivalKinds).
function rivalView(rival, rating, dealt = null) {
  const character = engineCharacter(rival);
  return {
    id: rival.id,
    name: rival.name,
    classId: rival.class_id,
    className: classNameOf(character, content()),
    level: rival.level,
    appearance: rival.appearance,
    skin: character.skin,
    evolution: rival.evolution ?? null,
    // Its bust: the outfit worn, or the look of evolution worn.
    outfit: character.outfit ?? null,
    form: character.form ?? null,
    rating: rival.arena_rating,
    stakes: ratingStakes(rating, rival.arena_rating, content()),
    ...(dealt && { kinds: dealt.kinds, extra: dealt.extra }),
  };
}

// The items the rivals wear as saved, read for all of them at once (as the
// guild sieges' fightersOf), or null with no rival.
const wornStatement = (db, rivals) =>
  rivals.length === 0
    ? null
    : db.prepare(`SELECT id, character_id, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (SELECT value FROM json_each(?)) ORDER BY id`).bind(JSON.stringify(rivals.map((rival) => rival.id)));

// What each rival deals (#405, a player: „brakuje dokładnej informacji
// jakiego rodzaju obrażenia zadaje przeciwnik (…) Ułatwi to dobór
// odporności.”): the kinds of its blows and its enchanted weapon's element,
// from its fighter as it is saved (dealtKinds), by its id.
function rivalKinds(rivals, rows) {
  const worn = new Map(rivals.map((rival) => [rival.id, []]));
  for (const item of rows) worn.get(item.character_id)?.push({ id: item.id, equippedSlot: item.slot, ...JSON.parse(item.data) });
  return new Map(rivals.map((rival) => [rival.id, dealtKinds(playerCombatant({ character: engineCharacter(rival), equipped: worn.get(rival.id), name: rival.name }, content()))]));
}

// A fight's result from its defender's side: a rival's win is a lost defence.
const DEFENDER = { win: 'loss', loss: 'win', draw: 'draw' };

// A duel's fight with the attacker's numbers and the defender's (`stats`,
// in that order) on their units (#479).
const withStats = (fight, [attacker, defender]) => ({
  ...fight,
  allies: fight.allies.map((unit) => ({ ...unit, stats: attacker })),
  enemies: fight.enemies.map((unit) => ({ ...unit, stats: defender })),
});

// What a defence is told by (defenceView): the fight's row in arena_fights,
// whether its log is kept, and its attacker's character.
const DEFENCE_COLUMNS = 'f.id, f.created_at, f.result, f.defender_change, f.defender_rating, f.fight IS NOT NULL AS replay, c.name, c.class_id, c.level, c.evolution, c.appearance';

// A defence as its defender sees it: who challenged the character, how it
// went from its side and how its rating moved, and `replay` while the
// fight's log is kept to watch it (the fights before 875 have none).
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

// The character's last defences (the author's 762 A: who, how it went, how
// the rating moved; 875: the last few, each to watch again), the newest
// first, at most defences.shown of those kept (keepDays). Those since the
// last visit are `unseen`, and seen once shown: the newest one's id is kept
// (seen_id), also over a defence that came meanwhile, which is new at the
// next visit.
async function recentDefences(db, row, record) {
  const { results } = await db
    .prepare(`SELECT ${DEFENCE_COLUMNS} FROM arena_fights f JOIN characters c ON c.id = f.attacker_id WHERE f.defender_id = ? ORDER BY f.id DESC LIMIT ?`)
    .bind(row.id, rules().defences.shown)
    .all();
  if (results.length > 0 && results[0].id > record.seen_id) {
    await db.prepare('UPDATE arena_ratings SET seen_id = MAX(seen_id, ?) WHERE character_id = ?').bind(results[0].id, row.id).run();
  }
  return results.map((fight) => ({ ...defenceView(fight), unseen: fight.id > record.seen_id }));
}

// What the Arena's look tells of its other two tabs, the Karty and the Arena
// drużynowa, asked while the duels are read. An error of theirs is told where
// the view waits for them, also when the look has ended before.
function tabsBeside(db, row, now) {
  const tabs = Promise.all([cardArenaBrief(db, row, now), teamArenaBrief(db, row, now)]);
  tabs.catch(() => {});
  return tabs;
}

// The Arena for the page: the character's rating, its league and place in
// it on this week's table, the fights left today, the rivals offered and
// the draws of others left today, its last fight with its log, its last
// defences (`defences`, at a look), this week's table of its league (the
// league it plays in, or before its first fight of the week the one its levels
// would play in, leagueTable in arena-leagues.js;
// the first table.size of it,
// the league's levels and its own place), the rewards of the places in that
// league (none while its class levels have no league) and those waiting for "Odbierz",
// the season's end, the numbers of
// the rules and the words of the screen; and its third tab, the Karty
// (card-arena.js, 900 A), where the Arena has them: its words and the card
// rewards waiting; and the Arena drużynowa (team-arena.js, #233) as much,
// where it is on.
async function arenaView(db, player, record, rivals, now, defences = null, tabs = tabsBeside(db, player.row, now)) {
  const { row } = player;
  const arena = rules();
  const week = arenaWeek(now, content());
  const worn = wornStatement(db, rivals);
  const [[cards, teams], [all, floors, due, wornRows]] = await Promise.all([
    tabs,
    db.batch([...leagueReads(db, 'duels', week), dueStatement(db, 'duels', row.id), ...(worn ? [worn] : [])]),
  ]);
  const dealt = rivalKinds(rivals, wornRows?.results ?? []);
  const { place, league, share, table } = await leagueTable(db, 'duels', week, { row, record, size: arena.table.size }, [all, floors]);
  const last = record.last_fight ? JSON.parse(record.last_fight) : null;
  const season = duelSeason(now, content());
  return {
    rating: record.rating,
    place,
    league,
    fights: { left: fightsLeft(record, now, content()), perDay: arena.fightsPerDay, endsAt: arenaDay(now, content()).endsAt },
    rivals: rivals.map((rival) => rivalView(rival, record.rating, dealt.get(rival.id))),
    rerolls: { left: rerollsLeft(record, now, content()), perDay: arena.rivals.rerollsPerDay },
    last,
    defences,
    table,
    rewards: {
      league: table.league?.number ?? null,
      tiers: table.league ? arenaRewardTiers(row.level, content(), share, table.league.byClass).map(rewardView) : [],
      due: due.results.map((frozen) => ({ week: frozen.week, place: frozen.place, league: frozen.league ?? null, ...rewardView(arenaReward(frozen.place, row.level, content(), frozenShare(frozen), frozenByClass(frozen))) })),
    },
    season: { endsAt: season.endsAt },
    // The numbers the rules name.
    numbers: {
      perDay: arena.fightsPerDay,
      rerolls: arena.rivals.rerollsPerDay,
      start: arena.rating.start,
      share: Math.round(arena.season.share * 100),
      ...winNumbers(row),
    },
    texts: { ...arena.texts, ...leagueWords(table.league) },
    cards,
    teams,
    now,
  };
}

// GET /api/settlement/arena: the Arena at a look, with the last defences,
// those since the look before marked; rivals are drawn when fewer than
// rivals.count wait.
export async function getArena(context) {
  const { player } = await requirePlayer(context);
  requireArena(player.row);
  const db = context.env.DB;
  const now = context.now;
  // What does not wait for one another is asked side by side.
  const tabs = tabsBeside(db, player.row, now);
  const record = await recordNow(db, player.row, now);
  const [offered, defences] = await Promise.all([offeredRivals(db, player.row, record, now), recentDefences(db, player.row, record)]);
  return json({ arena: await arenaView(db, player, offered.record, offered.rivals, now, defences, tabs) });
}

// The fighter of a character as it is saved: its stats, gear, skills and
// evolution (arenaDuel takes nothing else); also the Pojedynki towarzyskie's
// (friend-duels.js).
export const fighterOf = (player) => ({ character: engineCharacter(player.row), equipped: equippedItems(player), name: player.row.name });

// The rival of those offered (`record`'s) the next fight of „Walcz
// {count} razy” goes to (#322): each as it is saved now, its chances
// counted in rivals.seriesSamples duels without their logs (fightOdds),
// with seeds of the two characters, so the same gear gives the same
// chances, and what each result with it brings the rating (ratingStakes);
// the one seriesRival picks, with its character, or null with none left.
async function seriesPick(db, player, record) {
  const attacker = fighterOf(player);
  const { seriesSamples } = rules().rivals;
  const offered = await rivalsOf(db, player.row, record);
  const loaded = await Promise.all(offered.map((rival) => loadCharacter(db, rival.id)));
  const rivals = offered.flatMap((rival, index) => {
    const character = loaded[index];
    if (!character) return [];
    const defender = fighterOf(character);
    const odds = fightOdds((seed) => arenaDuel({ attacker, defender, seed }, content(), { record: false }).result, seriesSamples, `arena-odds:${player.row.id}:${rival.id}`);
    return [{ id: rival.id, level: rival.level, odds, stakes: ratingStakes(record.rating, rival.arena_rating, content()), character }];
  });
  return seriesRival(rivals);
}

// POST /api/settlement/arena/fight { rivalId }: one of today's fights with
// one of the rivals offered; { pick: 'best' } instead of a rivalId, a fight
// after the first of „Walcz {count} razy”, with the rival seriesPick picks
// (#322). One of another league by now is no rival any more (outgrown). The duel and both ratings' moves (the
// attacker's by rating.attackK, the defender's by rating.defenceK), the
// fight written down with its log for the defender's notice and playback,
// the day's count, this week's table and new rivals around the new rating
// (the one just fought only when no other is there) are saved in one batch
// over the record as read, while the rival is still there and the fight's
// week is not frozen yet: a fight sent just before Monday's midnight and
// saved after another look froze its week would miss that week's table for
// good (11.11.2026); it is refused, and fought again it counts in the new
// week. The ratings the last fight shows and those the fight keeps are the
// ones saved, also when a defence moved the character's rating meanwhile.
// Gives the fight, with its log, and the Arena after it.
export async function arenaFight(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireArena(row);
  const now = context.now;
  const body = await readJson(context.request);
  const db = context.env.DB;
  const record = await recordNow(db, row, now);
  if (fightsLeft(record, now, content()) <= 0) throw new ApiError(409, 'used', texts().used);
  const picked = body.pick === 'best' ? await seriesPick(db, player, record) : null;
  const rivalId = picked ? picked.id : Number(body.rivalId);
  if (!Number.isInteger(rivalId) || !JSON.parse(record.rivals).includes(rivalId)) throw new ApiError(409, 'gone', texts().gone);
  const rival = picked ? picked.character : await loadCharacter(db, rivalId);
  if (!rival || !fairRival(rival.row, row)) throw new ApiError(409, 'gone', texts().gone);
  const standing = await standingNow(db, row, record, now);
  const rivalRecord = await db
    .prepare(`SELECT r.rating, ${standing.sql} AS other FROM characters c LEFT JOIN arena_ratings r ON r.character_id = c.id WHERE c.id = ?`)
    .bind(...standing.binds, rivalId)
    .first();

  const seed = newSeed();
  const duel = arenaDuel({ attacker: fighterOf(player), defender: fighterOf(rival), seed }, content());
  // Each side with its numbers as it fought (fightStats), for the playback
  // alone: a rival's are seen only in a fight, no longer on its card
  // (#479). The defender's playback turns the sides (defenderFight), and
  // its rival's numbers with them.
  const fight = withStats(duel.fight, [fightStats(player, now), fightStats(rival, now)]);
  const before = { attacker: record.rating, defender: rivalRecord?.rating ?? rules().rating.start };
  const changes = ratingChanges(before.attacker, before.defender, duel.result, content());
  const after = { attacker: before.attacker + changes.attacker, defender: before.defender + changes.defender };
  const candidates = await candidatesFor(db, row, after.attacker, seed, standing);
  if (outgrown(rivalRecord?.other, candidates, rules().rivals.count)) throw new ApiError(409, 'gone', texts().gone);
  const next = drawRivals(candidates, seed, content(), [rivalId]).map((one) => one.id);
  const today = arenaDay(now, content()).key;
  const { floor } = rules().rating;
  const gold = goldOfFight(row, duel.result === 'win');
  const last = {
    at: now,
    rival: { id: rivalId, name: rival.row.name, classId: rival.row.class_id, className: classNameOf(engineCharacter(rival.row), content()), level: rival.row.level },
    result: duel.result,
    limit: duel.limit,
    before: before.attacker,
    after: after.attacker,
    change: changes.attacker,
    gold,
    fight,
  };
  const week = arenaWeek(now, content()).key;
  const ratingNow = '(SELECT rating FROM arena_ratings WHERE character_id = ?)';
  await atomically(
    db,
    [
      assertion(db, "(SELECT COALESCE(day, '') || ':' || fights || ':' || rivals FROM arena_ratings WHERE character_id = ?) = ?", [
        row.id,
        `${record.day ?? ''}:${record.fights}:${record.rivals}`,
      ]),
      assertion(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM arena_weeks WHERE week = ?)', [rivalId, week]),
      recordStatement(db, rivalId, now),
      db
        .prepare(
          `UPDATE arena_ratings SET rating = MAX(?, rating + ?), fights = CASE WHEN day = ? THEN fights + 1 ELSE 1 END, day = ?, ${weekSet('duels')}, week = ?, rivals = ?,
             last_fight = json_set(?, '$.before', rating, '$.after', MAX(?, rating + ?), '$.change', MAX(?, rating + ?) - rating)
           WHERE character_id = ?`,
        )
        .bind(floor, changes.attacker, today, today, ...weekBinds('duels', week, row), week, JSON.stringify(next), JSON.stringify(last), floor, changes.attacker, floor, changes.attacker, row.id),
      db.prepare('UPDATE arena_ratings SET rating = MAX(?, rating + ?) WHERE character_id = ?').bind(floor, changes.defender, rivalId),
      db
        .prepare(
          `INSERT INTO arena_fights (attacker_id, defender_id, created_at, result, attacker_change, defender_change, attacker_rating, defender_rating, seed, fight)
           VALUES (?, ?, ?, ?, ?, ?, ${ratingNow}, ${ratingNow}, ?, ?)`,
        )
        .bind(row.id, rivalId, now, duel.result, changes.attacker, changes.defender, row.id, rivalId, seed, JSON.stringify(fight)),
      // A duel won counts for the achievements (achievements.js).
      ...featGains(db, row.id, { arenaWins: duel.result === 'win' ? 1 : 0 }),
      // And every duel fought for the narrator's quests (arena), whatever
      // its result.
      ...questStatements(db, player, now, { duels: 1 }),
      // And for the Próby Gildii's trial, as the teams' fights (team-arena.js);
      // for the guild's bet with the Czart one won (guild-bet.js).
      ...trialProgress(db, row.id, { arenaFights: 1, arenaWins: duel.result === 'win' ? 1 : 0 }, now),
      ...goldStatements(db, row, gold),
    ],
    changed,
  );
  const [saved, purse] = await Promise.all([recordOf(db, row, now), purseAfter(db, row, gold, now)]);
  return json({ fight: JSON.parse(saved.last_fight), arena: await arenaView(db, player, saved, await rivalsOf(db, row, saved), now), ...purse });
}

// POST /api/settlement/arena/reroll: other rivals instead of those offered
// ("Losuj innych"; players in the chat, and the author: „losowanie powinno
// losować z podobnych Punktami Areny ludzi spośród puli”, 874),
// rivals.rerollsPerDay times a Polish day, without using up a fight. They
// are drawn from the same pool around the character's rating as any
// rivals (candidatesFor), those not offered now first (drawRivals). A
// draw that brings nobody new, with too few characters around the rating,
// is refused and not counted. The rivals and the day's count are saved in
// one batch over the record as read, so two taps make one draw. Gives the
// Arena after it.
export async function rerollArenaRivals(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireArena(row);
  const db = context.env.DB;
  const now = context.now;
  const record = await recordNow(db, row, now);
  if (rerollsLeft(record, now, content()) <= 0) throw new ApiError(409, 'no_rerolls', texts().rerollsUsed);
  const offered = JSON.parse(record.rivals);
  const seed = newSeed();
  const drawn = drawRivals(await candidatesFor(db, row, record.rating, seed, await standingNow(db, row, record, now)), seed, content(), offered).map((one) => one.id);
  if (drawn.every((id) => offered.includes(id))) throw new ApiError(409, 'no_others', texts().noOthers);
  const today = arenaDay(now, content()).key;
  await atomically(
    db,
    [
      assertion(db, "(SELECT COALESCE(reroll_day, '') || ':' || rerolls || ':' || rivals FROM arena_ratings WHERE character_id = ?) = ?", [
        row.id,
        `${record.reroll_day ?? ''}:${record.rerolls}:${record.rivals}`,
      ]),
      db
        .prepare('UPDATE arena_ratings SET rivals = ?, rerolls = CASE WHEN reroll_day = ? THEN rerolls + 1 ELSE 1 END, reroll_day = ? WHERE character_id = ?')
        .bind(JSON.stringify(drawn), today, today, row.id),
    ],
    changed,
  );
  const saved = await recordOf(db, row, now);
  return json({ arena: await arenaView(db, player, saved, await rivalsOf(db, row, saved), now) });
}

// GET /api/settlement/arena/defences/:id: one of the character's defences
// with its log, for the playback (875; players in the chat: a replay of a
// defence, won or not), from the defender's side (defenderFight). Only the
// defender's own, and only while the fight is kept (keepDays) with its log:
// the fights before 875 have none, and the Arena offers no playback of them.
export async function getArenaDefence(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireArena(row);
  const id = Number(context.params.id);
  const missing = () => new ApiError(404, 'no_replay', texts().noReplay);
  if (!Number.isSafeInteger(id)) throw missing();
  const db = context.env.DB;
  await catchUp(db, context.now);
  const fight = await db
    .prepare(`SELECT ${DEFENCE_COLUMNS}, f.fight FROM arena_fights f JOIN characters c ON c.id = f.attacker_id WHERE f.id = ? AND f.defender_id = ?`)
    .bind(id, row.id)
    .first();
  if (!fight?.fight) throw missing();
  return json({ defence: { ...defenceView(fight), fight: defenderFight(JSON.parse(fight.fight)) } });
}

// POST /api/settlement/arena/claim { week }: the reward of the character's
// place on a frozen week's table, once: its Punkty Systemu (its league's
// share, frozenShare) and the gold for its level now, and the podium's item
// into the bag (arena-rewards.js).
export async function claimArenaReward(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireArena(row);
  const body = await readJson(context.request);
  const week = String(body.week ?? '');
  const db = context.env.DB;
  const now = context.now;
  await catchUp(db, now);
  const frozen = await dueStatement(db, 'duels', row.id, week).first();
  if (!frozen) throw new ApiError(409, 'no_reward', texts().noReward);
  const reward = arenaReward(frozen.place, row.level, content(), frozenShare(frozen), frozenByClass(frozen));
  const item = claimedItem(player, reward, `${row.id}:arena:${week}`, now);
  const gone = () => new ApiError(409, 'no_reward', texts().noReward);
  await atomically(
    db,
    [
      assertion(db, '(SELECT claimed_at FROM arena_weeks WHERE character_id = ? AND week = ?) IS NULL', [row.id, week]),
      db.prepare('UPDATE arena_weeks SET claimed_at = ? WHERE character_id = ? AND week = ?').bind(now, row.id, week),
      db.prepare('UPDATE characters SET gold = gold + ?, system_points = system_points + ?, version = version + 1 WHERE id = ?').bind(reward.gold, reward.systemPoints, row.id),
      ...itemInserts(db, row, item, now),
    ],
    gone,
  );
  const after = await loadPlayer(db, session.userId);
  const record = await recordOf(db, after.row, now);
  return json({
    reward: { week, place: frozen.place, ...claimedReward(after, reward, item, texts().claimed) },
    arena: await arenaView(db, after, record, await rivalsOf(db, after.row, record), now),
    character: characterView(after, now),
  });
}
