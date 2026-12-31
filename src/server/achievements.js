// Osiągnięcia z tytułami (1030; 1036.1–1036.2 accepted, the title only in
// the profile and the Ranking: 1036.3 B; data/achievements.json, the counts
// in src/engine/achievements.js): the character's facts, gathered at a look
// at the window; an achievement reached waits there with its reward (Punkty
// Czasu and Punkty Systemu) until its "Odbierz", once (the author,
// 3.12.2026: „Niech Achievementy też się świecą żółtą kropką a nagrody będą
// ręcznie do odebrania”); its title the character may wear once claimed.
// How many wait lights the yellow dot on Postać and on its "Osiągnięcia".
// The counts the game kept nowhere before go in `feats` (featGains), from
// the version that brought them (0.4.6; those of the Postrach Krainy, the
// cards, the Labirynt's Piekielny, the Oblężenia and the Podbój from 0.6.26,
// the author, 3.12.2026: „więcej osiągnięć trzeba też zrobić różnych
// dziedzin”).

import {
  achievementFact,
  achievementOf,
  achievementsView,
  areaOpenFor,
  cardHomes,
  cultivationProgress,
  fortressStands,
  mountStage,
  titleOf,
  waitingAchievements,
  wornTitle,
} from '../engine/index.js';
import { characterChanged } from './atomic.js';
import { characterView, earlyAreaOf, loadPlayer, requirePlayer } from './characters.js';
import { content, contentIn } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { comingEvents } from './newyear.js';
import { requirePlayable } from './sessions.js';

const WEEK = 7 * 24 * 3600000;

// The statement that adds `gains` ({ monsters: 3, gold: 120 }) to a
// character's feats, or none for nothing to add; with `when` ({ sql, binds })
// only where that holds as the batch runs (an order of the Oblężenie counted
// once a turn, the Postrach Krainy's last blow only when this hit felled it).
export function featGains(db, characterId, gains, when = null) {
  const entries = Object.entries(gains).filter(([, value]) => value > 0);
  if (entries.length === 0 || characterId === null || characterId === undefined) return [];
  const sets = entries.map(() => '?, COALESCE(json_extract(feats, ?), 0) + ?').join(', ');
  return [
    db
      .prepare(`UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), ${sets}) WHERE id = ?${when ? ` AND ${when.sql}` : ''}`)
      .bind(...entries.flatMap(([key, value]) => [`$.${key}`, `$.${key}`, value]), characterId, ...(when?.binds ?? [])),
  ];
}

// What counts for the achievements of a character (its row): its feats,
// levels, forms, professions, cards, the Arena's rating and best week, its
// weeks in its guild, its friends, its best Tower floor, its series of days,
// its Kultywacja and the creatures it met. Lands by their Polish names (the
// data's `land`), whatever the page's language.
export async function factsOf(db, row, now) {
  const [cards, arena, member, friends, podium, greatChests, house, rift, fortress] = await db.batch([
    // Its own cards only, as the Encyklopedia counts them (ownCardCollection
    // in cards.js): those from others leave the counts as they were.
    db.prepare('SELECT monster_id FROM cards WHERE character_id = ? AND copies > traded').bind(row.id),
    db.prepare('SELECT rating FROM arena_ratings WHERE character_id = ?').bind(row.id),
    db.prepare('SELECT joined_at FROM guild_members WHERE character_id = ?').bind(row.id),
    db
      .prepare('SELECT COUNT(DISTINCT CASE WHEN character_id = ? THEN friend_id ELSE character_id END) AS n FROM friends WHERE (character_id = ? OR friend_id = ?) AND accepted_at IS NOT NULL')
      .bind(row.id, row.id, row.id),
    // Its best place in a week of the Arena gone by (pvp-arena.js).
    db.prepare('SELECT MIN(place) AS best FROM arena_weeks WHERE character_id = ?').bind(row.id),
    // The great chests of the Mapa za Bramą it opened (guild-map.js).
    db.prepare('SELECT COUNT(*) AS n FROM guild_map_chests WHERE character_id = ? AND claimed_at >= ?').bind(row.id, row.created_at),
    // The Wystrój of its Chata (house.js).
    db.prepare('SELECT decor FROM houses WHERE character_id = ?').bind(row.id),
    // The Najazdy it won and drove back (invasions.js).
    db.prepare('SELECT won, defended FROM rifts WHERE character_id = ?').bind(row.id),
    // Its Warownia, standing or on its way.
    db.prepare("SELECT building_id, level, started_at, ends_at FROM buildings WHERE character_id = ? AND building_id = 'fortress'").bind(row.id),
  ]);
  const polish = contentIn('pl');
  const feats = JSON.parse(row.feats ?? '{}');
  // Each profession's level, by its id.
  const professionLevels = Object.fromEntries(Object.entries(JSON.parse(row.professions ?? '{}')).map(([id, one]) => [id, typeof one === 'number' ? one : (one?.level ?? 0)]));
  const professions = Object.values(professionLevels);
  const professionsAt = (level) => professions.filter((one) => one >= level).length;
  const towers = Object.values(JSON.parse(row.towers ?? '{}').best ?? {});
  // The cards by land: each land's cards and those the character has.
  const owned = new Set(cards.results.map((card) => card.monster_id));
  const lands = new Map();
  for (const [id, home] of cardHomes(polish)) {
    const land = lands.get(home.landName) ?? { count: 0, target: 0 };
    land.target += 1;
    if (owned.has(id)) land.count += 1;
    lands.set(home.landName, land);
  }
  const whole = [...lands.values()].filter((land) => land.target > 0 && land.count >= land.target).length;
  const best = [...lands.values()].sort((a, b) => b.count / b.target - a.count / a.target)[0] ?? { count: 0, target: 1 };
  // The places of a land open to the character as on an exploration: by its
  // class level, or one opened early in the Sala prób (areaOpenFor), not by
  // the character's level (moderator (poz. 263), 3.12.2026: Nawia reached at
  // the 275th class level and no Odkrywca Nawii).
  const early = earlyAreaOf(row);
  const openIn = (land) =>
    polish.regions
      .filter((region) => region.land === land)
      .flatMap((region) => region.areas)
      .filter((area) => areaOpenFor(area, row.class_level, early, polish));
  // The stage of its evolution (content.js in the engine): 1 the first,
  // chosen at the 50th class level, up to 5, the fifth form.
  const stage = polish.evolutionsById[row.evolution]?.stage ?? 0;
  const bestWeek = podium.results[0]?.best ?? null;
  const facts = {
    ...feats,
    level: row.level,
    // A form reached counts in the forms after it too: the third form's
    // achievement waits for a character in its fourth or fifth form as well
    // (until 0.6.26 only in the third).
    firstForm: stage >= 1 ? 1 : 0,
    secondForm: stage >= 2 ? 1 : 0,
    thirdForm: stage >= 3 ? 1 : 0,
    fourthForm: stage >= 4 ? 1 : 0,
    fifthForm: stage >= 5 ? 1 : 0,
    // The Kultywacja's level as its screen shows it (cultivation.js).
    cultivation: cultivationProgress({ level: row.cultivation_level ?? 0, xp: row.cultivation_xp ?? 0 }, 0, polish).level,
    // The creatures met in fights, as the Bestiariusz names them.
    bestiary: JSON.parse(row.met ?? '[]').length,
    arenaPodium: bestWeek !== null && bestWeek <= 3 ? 1 : 0,
    professionTop: Math.max(0, ...professions),
    professionsAt10: professionsAt(10),
    professionsAt25: professionsAt(25),
    professionsAt50: professionsAt(50),
    professionsAt100: professionsAt(100),
    professionsAt150: professionsAt(150),
    professionsAt200: professionsAt(200),
    cards: owned.size,
    landCards: whole > 0 ? 1 : 0,
    landsOfCards: whole,
    arenaRating: arena.results[0]?.rating ?? 0,
    guildWeeks: member.results[0] ? Math.floor((now - member.results[0].joined_at) / WEEK) : 0,
    friends: friends.results[0]?.n ?? 0,
    towerFloor: Math.max(0, ...towers.map(Number).filter(Number.isFinite)),
    streaks: row.streak_done ?? 0,
    greatChests: greatChests.results[0]?.n ?? 0,
    houseDecor: house.results[0]?.decor ?? 0,
    // The whole hours its explorations took, of the minutes counted.
    huntHours: Math.floor((feats.huntMinutes ?? 0) / 60),
    invasionsWon: rift.results[0]?.won ?? 0,
    invasionsDefended: rift.results[0]?.defended ?? 0,
    ...settlementFacts(row, fortress.results, now, polish),
    shown: { landCards: best },
  };
  // Each land's own count (achievementFact): the Łysogóry's explorer and
  // Nawia's count their lands apart; so does each profession's.
  for (const one of polish.achievements.groups.flatMap((group) => group.list)) {
    if (one.count === 'landPlaces') facts[achievementFact(one)] = openIn(one.land).length;
    if (one.count === 'landReached') facts[achievementFact(one)] = openIn(one.land).length > 0 ? 1 : 0;
    if (one.count === 'professionLevel') facts[achievementFact(one)] = professionLevels[one.profession] ?? 0;
  }
  return facts;
}

// What its Osada and its camp give: the residents it is Przyjaciel with, the
// privileges of its Dąb, its mount's stage (3 the Rumak, 4 and up the
// specialized ones, which count as one), its companions and whether its Obóz
// is a Warownia (`rows`: that building's own).
function settlementFacts(row, rows, now, content) {
  const settlement = JSON.parse(row.settlement ?? '{}');
  const friend = content.settlement?.standings?.at(-1)?.points ?? Infinity;
  const stored = Object.fromEntries(rows.map((one) => [one.building_id, { level: one.level, startedAt: one.started_at, endsAt: one.ends_at }]));
  return {
    residentFriends: (content.settlement?.residents ?? []).filter((resident) => (settlement.relations?.[resident.id] ?? 0) >= friend).length,
    oakLeaves: settlement.oak?.leaves?.length ?? 0,
    mounts: Math.min(4, mountStage(settlement, content)),
    companions: settlement.companions?.length ?? 0,
    fortress: fortressStands(stored, now, content) ? 1 : 0,
  };
}

// The achievements whose rewards a character (its row) claimed, by id, with
// the moment: before 3.12.2026 those given at a look at the window.
const claimedOf = (row) => JSON.parse(row.achievements ?? '{}');

const viewOf = (row, facts, claimed, now) => achievementsView(facts, claimed, row.title ?? null, row.appearance, content(), comingEvents(now));

// How many achievements a character (its row) reached whose rewards wait to
// be claimed: the yellow dot on Postać and on its "Osiągnięcia" (GET
// /api/character and GET /api/achievements/waiting).
export const achievementsWaiting = async (db, row, now) => waitingAchievements(await factsOf(db, row, now), claimedOf(row), content()).length;

// GET /api/achievements: the window, nothing given at a look any more;
// `achievementsWaiting` for the dot.
export async function getAchievements(context) {
  const { player } = await requirePlayer(context);
  const view = viewOf(player.row, await factsOf(context.env.DB, player.row, context.now), claimedOf(player.row), context.now);
  return json({ achievements: view, achievementsWaiting: view.waiting });
}

// GET /api/achievements/waiting: how many achievements wait to be claimed,
// for the dot, which the page asks for every few minutes while the game is
// in front and as Postać opens (src/client/achievements.js). It reads the
// character's row alone, without its items, buildings and the rest: the
// facts need nothing else, and the check stays light.
export async function getAchievementsWaiting(context) {
  const session = await requirePlayable(context);
  const db = context.env.DB;
  const row = await db.prepare("SELECT * FROM characters WHERE user_id = ? AND role = 'player'").bind(session.userId).first();
  if (!row) throw new ApiError(404, 'no_character', 'Nie masz jeszcze postaci.');
  return json({ achievementsWaiting: await achievementsWaiting(db, row, context.now) });
}

// The rewards of the achievements `pick` chooses among those waiting
// (`waiting`, `claimed`: those claimed before) to the character, claimed in
// one statement that holds only while the character is as read: two taps
// at once, or a tap on two devices, give them once, and the one that lost
// the race is told the character changed (409).
async function claimRewards(context, session, player, pick) {
  const db = context.env.DB;
  const row = player.row;
  const facts = await factsOf(db, row, context.now);
  const claimed = claimedOf(row);
  const list = pick(waitingAchievements(facts, claimed, content()), claimed);
  const after = { ...claimed, ...Object.fromEntries(list.map((one) => [one.id, context.now])) };
  const reward = {
    timePoints: list.reduce((sum, one) => sum + (one.reward.timePoints ?? 0), 0),
    systemPoints: list.reduce((sum, one) => sum + (one.reward.systemPoints ?? 0), 0),
  };
  const { meta } = await db
    .prepare('UPDATE characters SET achievements = ?, time_points = time_points + ?, system_points = system_points + ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(after), reward.timePoints, reward.systemPoints, row.id, row.version)
    .run();
  if (meta.changes !== 1) throw characterChanged();
  const loaded = await loadPlayer(db, session.userId);
  const view = viewOf(loaded.row, facts, after, context.now);
  return json({
    achievements: view,
    claimed: list.map((one) => ({ id: one.id, name: one.name, title: titleOf(one, row.appearance), reward: one.reward })),
    reward,
    achievementsWaiting: view.waiting,
    character: characterView(loaded, context.now),
  });
}

// POST /api/achievements/claim { id }: the reward of one achievement
// reached, once.
export async function claimAchievement(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const texts = content().achievements.texts;
  const one = typeof body.id === 'string' ? achievementOf(body.id, content()) : null;
  if (!one) throw new ApiError(404, 'no_achievement', texts.unknown);
  return claimRewards(context, session, player, (waiting, claimed) => {
    if (claimed[one.id]) throw new ApiError(409, 'claimed', 'Ta nagroda jest już odebrana.');
    if (!waiting.some((each) => each.id === one.id)) throw new ApiError(409, 'not_reached', texts.notReached);
    return [one];
  });
}

// POST /api/achievements/claim-all: the rewards of every achievement
// reached and not claimed yet, in one go ("Odbierz wszystkie").
export async function claimAllAchievements(context) {
  const { session, player } = await requirePlayer(context);
  return claimRewards(context, session, player, (waiting) => {
    if (waiting.length === 0) throw new ApiError(409, 'nothing_to_claim', 'Nie ma nagród do odebrania.');
    return waiting;
  });
}

// POST /api/achievements/title { id }: the title of an achievement claimed
// to wear, or none (id null).
export async function wearTitle(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const claimed = claimedOf(player.row);
  const id = body.id ?? null;
  if (id !== null && (typeof id !== 'string' || !claimed[id] || !achievementOf(id, content()))) throw new ApiError(400, 'invalid_title', 'Tego tytułu jeszcze nie masz.');
  await db.prepare('UPDATE characters SET title = ?, version = version + 1 WHERE id = ?').bind(id, player.row.id).run();
  const loaded = await loadPlayer(db, session.userId);
  const view = viewOf(loaded.row, await factsOf(db, loaded.row, context.now), claimed, context.now);
  return json({ achievements: view, achievementsWaiting: view.waiting });
}

// The title a character (its row) wears, in the page's language, or null:
// for its profile and the Ranking.
export const titleText = (row) => wornTitle(row.title ?? null, claimedOf(row), row.appearance, content());
