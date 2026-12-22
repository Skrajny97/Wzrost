// The Arena in the Osada (data/settlement.json, arena; src/engine/pvp-arena.js;
// the author, 10.11.2026: „Musimy zacząć też pracować nad Areną PvP, bo
// rośnie baza graczy”, after a player's „Więcej rywalizacji między
// graczami”; his choice 762 A), only where ARENA is on (features.js), from
// the arena unlock's character level (unlocks.json), in the Osada.
//
// Asynchronous: the player never waits for the rival. Five fights a Polish
// day: the player picks one of three rivals of a similar rating (other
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
// The week's table holds the characters that fought that week, in four
// leagues by their level (1707 B, weekLeagues), each by rating; the first
// request of the Arena in a new week freezes the weeks gone by once for
// everyone (arena_weeks, as the guilds' Sława, guild-fame.js), and each
// place in a league there brings its reward, claimed once with "Odbierz",
// however late. The first request of a new season, from a month's first
// Monday (duelSeason), moves every rating back to the start (1708 A;
// before, halfway, from the 1st of the month). Every request of the Arena
// catches up so before anything else (catchUp). A fight is one
// batch that holds only while the attacker's record is as read
// (atomic.js), so two taps make one fight, as a draw of other rivals is;
// the rival's rating moves by what the fight changed, also if another
// fight moved it meanwhile. Tables: migrations/0107_pvp_arena.sql,
// 0109_arena_rerolls_and_defences.sql and 0204_arena_leagues.sql.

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
  duelTempo,
  fightOdds,
  fightsLeft,
  leagueOfLevel,
  playerCombatant,
  ratingChanges,
  ratingStakes,
  rerollsLeft,
  seasonFactor,
  seriesRival,
  weekLeagues,
} from '../engine/index.js';
import { assertion, atomically } from './atomic.js';
import { featGains } from './achievements.js';
import { claimedItem, claimedReward, itemInserts, rewardView } from './arena-rewards.js';
import { cardArenaBrief } from './card-arena.js';
import { characterView, engineCharacter, equippedItems, fightStats, loadCharacter, loadPlayer, questStatements, requirePlayer } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { arenaOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { OWN_CHARACTERS } from './roles.js';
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
  requireOpen(row);
  if (row.level < unlockLevel()) throw new ApiError(403, 'locked', texts().locked.replace('{level}', String(unlockLevel())));
}

// A character the Arena may offer as a rival to `row`'s: of another
// account, played or set aside, at the Arena's level at least.
const fairRival = (rival, row) => rival.user_id !== row.user_id && ['player', 'aside'].includes(rival.role) && rival.level >= unlockLevel();

// Every request of the Arena first catches up with time, in one batch: the
// weeks gone by are frozen, once for everyone, with the league, place and
// rating of each character that fought in them (frozenWeeks; its `week` is
// the last one it fought, and no character fights in a new week before
// this has run); a new season moves the ratings of the seasons before
// toward the start (seasonFactor, the same rounding as seasonRating), after
// the freeze, so a week is frozen on the ratings it was fought for; the
// fights older than keepDays go.
async function catchUp(db, now) {
  const week = arenaWeek(now, content()).key;
  const season = duelSeason(now, content()).index;
  const { start } = rules().rating;
  const [{ results: seasons }, { results: closing }] = await db.batch([
    db.prepare('SELECT DISTINCT season FROM arena_ratings WHERE season < ?').bind(season),
    db
      .prepare(
        `SELECT r.character_id AS id, r.week, r.rating, c.level FROM arena_ratings r JOIN characters c ON c.id = r.character_id
         WHERE r.week IS NOT NULL AND r.week < ? AND NOT EXISTS (SELECT 1 FROM arena_weeks w WHERE w.week = r.week)`,
      )
      .bind(week),
  ]);
  await db.batch([
    ...frozenWeeks(db, closing),
    ...seasons.map(({ season: from }) =>
      db
        .prepare('UPDATE arena_ratings SET rating = ? + CAST(ROUND((rating - ?) * ?) AS INTEGER), season = ? WHERE season = ?')
        .bind(start, start, seasonFactor(season - from, content()), season, from),
    ),
    db.prepare('DELETE FROM arena_fights WHERE created_at < ?').bind(now - rules().keepDays * DAY),
  ]);
}

// The statement that freezes the weeks gone by (catchUp) from the records
// that fought in them (`closing`, with their characters' levels now): each
// character with its league and place there (weekLeagues, 1707 B) and its
// rating, all in one JSON value bound (D1 binds 100 values a statement at
// most), those of a character gone meanwhile left out. None when no week
// waits.
function frozenWeeks(db, closing) {
  if (closing.length === 0) return [];
  /** @type {Map<string, any[]>} */
  const weeks = new Map();
  for (const one of closing) weeks.set(one.week, [...(weeks.get(one.week) ?? []), one]);
  const rows = [...weeks].flatMap(([week, list]) => {
    const leagues = weekLeagues(list, content());
    return list.map((one) => [one.id, week, leagues.get(one.id).league, leagues.get(one.id).place, one.rating]);
  });
  const at = (index) => `json_extract(s.value, '$[${index}]')`;
  return [
    db
      .prepare(
        `INSERT OR IGNORE INTO arena_weeks (character_id, week, league, place, rating)
         SELECT ${[0, 1, 2, 3, 4].map(at).join(', ')} FROM json_each(?) AS s WHERE EXISTS (SELECT 1 FROM characters c WHERE c.id = ${at(0)})`,
      )
      .bind(JSON.stringify(rows)),
  ];
}

// The statement that gives a character its record in the Arena, with the
// start rating, unless it has one.
const recordStatement = (db, characterId, now) =>
  db.prepare('INSERT OR IGNORE INTO arena_ratings (character_id, rating, season) VALUES (?, ?, ?)').bind(characterId, rules().rating.start, duelSeason(now, content()).index);

// The character's record, made at its first look at the Arena.
async function recordOf(db, row, now) {
  const [, record] = await db.batch([recordStatement(db, row.id, now), db.prepare('SELECT * FROM arena_ratings WHERE character_id = ?').bind(row.id)]);
  return record.results[0];
}

// The characters a rival is drawn from: those fair to `row` (fairRival)
// whose level is near its own (1706 A: at most rivals.levelShare of the
// higher of the two levels apart, and at low levels rivals.levelMin
// levels), the nearest to `rating` first (one that never fought has the
// start rating), at most rivals.pool of them. When fewer are that near,
// those nearest in level fill the pool. Among as near ones the order
// `seed` gives, so a crowd at the start rating does not always offer the
// same few.
async function rivalCandidates(db, row, rating, seed) {
  const { start } = rules().rating;
  const { pool, levelShare, levelMin } = rules().rivals;
  const mix = 1 + (parseInt(seed.slice(0, 8), 16) % 999983);
  const { results } = await db
    .prepare(
      `SELECT c.id, COALESCE(r.rating, ?) AS rating FROM characters c LEFT JOIN arena_ratings r ON r.character_id = c.id
       WHERE c.${OWN_CHARACTERS} AND c.user_id <> ? AND c.level >= ?
       ORDER BY CASE WHEN ABS(c.level - ?) <= MAX(?, ? * MAX(c.level, ?)) THEN 0 ELSE ABS(c.level - ?) END,
         ABS(COALESCE(r.rating, ?) - ?), (c.id * ?) % 1000003 LIMIT ?`,
    )
    .bind(start, row.user_id, unlockLevel(), row.level, levelMin, levelShare, row.level, row.level, start, rating, mix, pool)
    .all();
  return results;
}

// The rivals offered, as stored (ids), each read as it is now; those no
// longer fair left out.
async function rivalsOf(db, row, record) {
  const ids = JSON.parse(record.rivals ?? '[]');
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT c.*, COALESCE(r.rating, ?) AS arena_rating FROM characters c LEFT JOIN arena_ratings r ON r.character_id = c.id WHERE c.id IN (SELECT value FROM json_each(?))`)
    .bind(rules().rating.start, JSON.stringify(ids))
    .all();
  return results.filter((rival) => fairRival(rival, row)).sort((a, b) => b.arena_rating - a.arena_rating || a.id - b.id);
}

// The rivals offered at a look at the Arena: those stored, or, while fewer
// than rivals.count of them are still fair, new ones drawn around the
// character's rating, kept only over the record as read. When another
// look drew first (two tabs, or a look still on its way), its draw is the
// one kept, so the one shown (11.11.2026: else rivals not stored were shown,
// and each "Walcz" on them was refused).
async function offeredRivals(db, row, record) {
  const kept = await rivalsOf(db, row, record);
  if (kept.length >= rules().rivals.count) return { record, rivals: kept };
  const seed = newSeed();
  const drawn = drawRivals(await rivalCandidates(db, row, record.rating, seed), seed, content()).map((one) => one.id);
  if (drawn.length <= kept.length) return { record, rivals: kept };
  const next = { ...record, rivals: JSON.stringify(drawn) };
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

// The Arena for the page: the character's rating, its league and place in
// it on this week's table, the fights left today, the rivals offered and
// the draws of others left today, its last fight with its log, its last
// defences (`defences`, at a look), this week's table of its league (1707
// B: the league it plays in, or before its first fight of the week the one
// its level would fall in, leagueOfLevel; the first table.size of it, the
// league's levels and its own place), the rewards of the places in that
// league and those waiting for "Odbierz", the season's end, the numbers of
// the rules and the words of the screen; and its third tab, the Karty
// (card-arena.js, 900 A), where the Arena has them: its words and the card
// rewards waiting; and the Arena drużynowa (team-arena.js, #233) as much,
// where it is on.
async function arenaView(db, player, record, rivals, now, defences = null) {
  const { row } = player;
  const arena = rules();
  const week = arenaWeek(now, content());
  const cards = await cardArenaBrief(db, row, now);
  const teams = await teamArenaBrief(db, row, now);
  const worn = wornStatement(db, rivals);
  const [table, due, wornRows] = await db.batch([
    db
      .prepare('SELECT r.character_id AS id, r.rating, c.name, c.class_id, c.level FROM arena_ratings r JOIN characters c ON c.id = r.character_id WHERE r.week = ?')
      .bind(week.key),
    db.prepare('SELECT week, place, league FROM arena_weeks WHERE character_id = ? AND claimed_at IS NULL ORDER BY week').bind(row.id),
    ...(worn ? [worn] : []),
  ]);
  const dealt = rivalKinds(rivals, wornRows?.results ?? []);
  const leagues = weekLeagues(table.results, content());
  const mine = record.week === week.key ? (leagues.get(row.id) ?? null) : null;
  const league = mine?.league ?? leagueOfLevel(table.results, leagues, row.level);
  const rows = table.results
    .filter((one) => leagues.get(one.id)?.league === league)
    .map((one) => ({ place: leagues.get(one.id)?.place ?? 0, id: one.id, name: one.name, classId: one.class_id, level: one.level, rating: one.rating, own: one.id === row.id }))
    .sort((a, b) => a.place - b.place);
  const levels = rows.map((one) => one.level);
  const place = mine?.place ?? null;
  const last = record.last_fight ? JSON.parse(record.last_fight) : null;
  const season = duelSeason(now, content());
  return {
    rating: record.rating,
    place,
    league: mine?.league ?? null,
    fights: { left: fightsLeft(record, now, content()), perDay: arena.fightsPerDay, endsAt: arenaDay(now, content()).endsAt },
    rivals: rivals.map((rival) => rivalView(rival, record.rating, dealt.get(rival.id))),
    rerolls: { left: rerollsLeft(record, now, content()), perDay: arena.rivals.rerollsPerDay },
    last,
    defences,
    table: {
      endsAt: week.endsAt,
      league: rows.length > 0 ? { number: league, from: Math.min(...levels), to: Math.max(...levels) } : null,
      rows: rows.slice(0, arena.table.size),
      own: place === null ? null : { place, rating: record.rating },
    },
    rewards: {
      league,
      tiers: arenaRewardTiers(row.level, content(), league).map(rewardView),
      due: due.results.map((frozen) => ({ week: frozen.week, place: frozen.place, league: frozen.league ?? null, ...rewardView(arenaReward(frozen.place, row.level, content(), frozen.league)) })),
    },
    season: { endsAt: season.endsAt },
    // The numbers the rules name: how many times slower a duel goes for two
    // characters of the character's own level (duelTempo, 1495 A), the move
    // healing and new shields start to fade on and the one they are gone
    // from (1498 A, #414), and the share of a blow reflection gives back at
    // most (every fight's since #414, balance.json combat.reflectCap).
    numbers: {
      perDay: arena.fightsPerDay,
      rerolls: arena.rivals.rerollsPerDay,
      tempo: Math.round(duelTempo(row.level, row.level, content()) * 10) / 10,
      fadeFrom: arena.duel.healFade.from,
      fadeEnd: Math.ceil(arena.duel.healFade.from + 1 / arena.duel.healFade.perMove),
      reflect: Math.round((arena.duel.reflectCap ?? content().balance.combat.reflectCap) * 100),
      moves: arena.duel.maxMoves,
      start: arena.rating.start,
      share: Math.round(arena.season.share * 100),
    },
    texts: arena.texts,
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
  await catchUp(db, now);
  const offered = await offeredRivals(db, player.row, await recordOf(db, player.row, now));
  const defences = await recentDefences(db, player.row, offered.record);
  return json({ arena: await arenaView(db, player, offered.record, offered.rivals, now, defences) });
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
// (#322). The duel and both ratings' moves (the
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
  await catchUp(db, now);
  const record = await recordOf(db, row, now);
  if (fightsLeft(record, now, content()) <= 0) throw new ApiError(409, 'used', texts().used);
  const picked = body.pick === 'best' ? await seriesPick(db, player, record) : null;
  const rivalId = picked ? picked.id : Number(body.rivalId);
  if (!Number.isInteger(rivalId) || !JSON.parse(record.rivals).includes(rivalId)) throw new ApiError(409, 'gone', texts().gone);
  const rival = picked ? picked.character : await loadCharacter(db, rivalId);
  if (!rival || !fairRival(rival.row, row)) throw new ApiError(409, 'gone', texts().gone);
  const rivalRecord = await db.prepare('SELECT rating FROM arena_ratings WHERE character_id = ?').bind(rivalId).first();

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
  const next = drawRivals(await rivalCandidates(db, row, after.attacker, seed), seed, content(), [rivalId]).map((one) => one.id);
  const today = arenaDay(now, content()).key;
  const { floor } = rules().rating;
  const last = {
    at: now,
    rival: { id: rivalId, name: rival.row.name, classId: rival.row.class_id, className: classNameOf(engineCharacter(rival.row), content()), level: rival.row.level },
    result: duel.result,
    limit: duel.limit,
    before: before.attacker,
    after: after.attacker,
    change: changes.attacker,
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
          `UPDATE arena_ratings SET rating = MAX(?, rating + ?), fights = CASE WHEN day = ? THEN fights + 1 ELSE 1 END, day = ?, week = ?, rivals = ?,
             last_fight = json_set(?, '$.before', rating, '$.after', MAX(?, rating + ?), '$.change', MAX(?, rating + ?) - rating)
           WHERE character_id = ?`,
        )
        .bind(floor, changes.attacker, today, today, week, JSON.stringify(next), JSON.stringify(last), floor, changes.attacker, floor, changes.attacker, row.id),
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
    ],
    changed,
  );
  const saved = await recordOf(db, row, now);
  return json({ fight: JSON.parse(saved.last_fight), arena: await arenaView(db, player, saved, await rivalsOf(db, row, saved), now) });
}

// POST /api/settlement/arena/reroll: other rivals instead of those offered
// ("Losuj innych"; players in the chat, and the author: „losowanie powinno
// losować z podobnych Punktami Areny ludzi spośród puli”, 874),
// rivals.rerollsPerDay times a Polish day, without using up a fight. They
// are drawn from the same pool around the character's rating as any
// rivals (rivalCandidates), those not offered now first (drawRivals). A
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
  await catchUp(db, now);
  const record = await recordOf(db, row, now);
  if (rerollsLeft(record, now, content()) <= 0) throw new ApiError(409, 'no_rerolls', texts().rerollsUsed);
  const offered = JSON.parse(record.rivals);
  const seed = newSeed();
  const drawn = drawRivals(await rivalCandidates(db, row, record.rating, seed), seed, content(), offered).map((one) => one.id);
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
// share, 1707 B) and the gold for its level now, and the podium's item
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
  const frozen = await db.prepare('SELECT place, league FROM arena_weeks WHERE character_id = ? AND week = ? AND claimed_at IS NULL').bind(row.id, week).first();
  if (!frozen) throw new ApiError(409, 'no_reward', texts().noReward);
  const reward = arenaReward(frozen.place, row.level, content(), frozen.league);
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
