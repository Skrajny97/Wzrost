// The Społeczność tab beside the chat (chat.js), from the same level: the
// Ranking postaci, the Znajomi and their daily Upominek (data/community.json).
// A friendship starts as an invitation from one character to another and
// holds once accepted. A friend may send a friend one Upominek each Warsaw
// day; what it gives is rolled when it is sent (giftReward). The receiver
// collects at most claimsPerDay a day, all waiting ones at once, and one not
// collected goes after keepDays days.

import { classNameOf, giftLevel, giftReward, highestProfession, isUnlocked, questPeriod, zoneMidnight } from '../engine/index.js';
import { characterView, loadPlayer } from './characters.js';
import { chatRole, requireChatter, veteranPart } from './chat.js';
import { content } from './content.js';
import { titleText } from './achievements.js';
import { nameColorOf } from './cosmetics.js';
import { tagAndCrest, tagAndCrestSql } from './tag-and-crest.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { duelsOf, duelsOn } from './friend-duels.js';
import { houseOn } from './features.js';
import { houseBuilt, houseStands } from './house.js';
import { HOUSE_RANKING } from './house-visits.js';
import { rowUnlocked } from './kept.js';
import { askedPage, lastOffset } from './ranking-pages.js';
import { worldBossTitleSql, worldBossTitleText } from './world-boss.js';
import { OWN_CHARACTERS } from './roles.js';

const today = (now) => questPeriod('daily', now, content()).key;
// The first day whose Upominek still waits to be collected: keepDays Warsaw
// days, today's among them, counted by the calendar. Going back keepDays
// times 24 hours (as before 0.2.70) came a day too late at 23:00–24:00 in
// the week after the autumn change of the clocks, so the Upominek of the
// first day kept was gone an hour early (the code review).
export const firstKept = (now) => questPeriod('daily', zoneMidnight(now, content().quests.timeZone, 1 - content().community.gift.keepDays), content()).key;

// The level of one of the character's professions (characters.professions,
// {"herbalism": {"level": 3, ...}}), 0 before its first work, and the
// highest of them.
const professionLevel = (id) => `coalesce(json_extract(c.professions, '$.${id}.level'), 0)`;
const levels = content().professions.map(({ id }) => professionLevel(id));
const PROFESSION_LEVEL = levels.length > 1 ? `max(${levels.join(', ')})` : levels[0];

// The Ranking's orders: by the character's level, by its class's, or by its
// highest profession's (only characters that have worked in one).
const ORDERS = {
  level: { order: 'c.level DESC, c.xp DESC, c.class_level DESC, c.class_xp DESC, c.id', where: '' },
  class: { order: 'c.class_level DESC, c.class_xp DESC, c.level DESC, c.xp DESC, c.id', where: '' },
  profession: { order: `${PROFESSION_LEVEL} DESC, c.level DESC, c.xp DESC, c.id`, where: ` AND ${PROFESSION_LEVEL} > 0` },
};

// The Wieże's orders, by=tower-solo and by=tower-party (#531, the author,
// 20.12.2026: „ranking wieży: solo i przymierzy”): the characters that
// have won a floor there, by the highest one (towers.js, best), a tie going
// to the one that reached it first (reached, kept since 0.8.37; a floor
// reached before that counts as the earliest), then by the level.
const towerFloor = (id) => `coalesce(json_extract(c.towers, '$.best.${id}'), 0)`;
const towerOrder = (id) => ({
  order: `${towerFloor(id)} DESC, coalesce(json_extract(c.towers, '$.reached.${id}'), 0), c.level DESC, c.xp DESC, c.id`,
  where: ` AND ${towerFloor(id)} > 0`,
  tower: id,
});
for (const { id } of content().towers.towers) ORDERS[`tower-${id}`] = towerOrder(id);

// The houses', by=house, where HOUSE is on: the characters with a Chata by
// its Wystrój (house.js).
const ordersNow = () => (houseOn() ? { ...ORDERS, house: { ...HOUSE_RANKING, house: true } } : ORDERS);

// One profession's order (by=profession&profession=<id>, the author,
// 15.11.2026: „by można było wybrac podkategorie czyli konkretne Profesje”):
// the characters that have worked in it, by its level. The id comes from
// the game's professions only, never as the player wrote it.
const professionOrder = (id) => ({ order: `${professionLevel(id)} DESC, c.level DESC, c.xp DESC, c.id`, where: ` AND ${professionLevel(id)} > 0` });

// The Kultywacja's, picked among the professions (the author, 29.12.2026: „w
// rankingu Profesji pojawia się też ranking Kultywacji”): the characters that
// have a level in it, by it. "Najwyższa" goes on without it.
const CULTIVATION_ID = 'cultivation';
const CULTIVATION_ORDER = { order: 'c.cultivation_level DESC, c.cultivation_xp DESC, c.level DESC, c.xp DESC, c.id', where: ' AND c.cultivation_level > 0' };

// GET /api/ranking?by=level|class|profession|tower-solo|tower-party|house[&profession=<id>][&class=<id>]&offset=…&limit=…:
// one page of the characters highest by the level of the character, of its
// class, of its highest profession or of the one profession given, with the
// professions to pick from in the answer (the author, 10.11.2026: „Ranking max 50 postaci +
// przewijanie listy na dalsze pozycje strona po stronie”), at most
// ranking.page of them from `offset` (ranking-pages.js), each with these
// levels and its place; how many characters the order has in all, and the
// player's own place among all of them, for "Moje miejsce". A page past the
// end, as when the list got shorter meanwhile, comes as the last one. With
// `class`, in every order, only the characters of that class, whatever
// their evolution, their places and the player's own among them (gracz
// poz. 45 through the author, 24.11.2026: „żeby wiedzieć np. czy się jest
// najlepszym klerykiem”); the class comes from the game's classes only.
// In a tower's order each row has the highest floor won there, in the houses'
// the Wystrój.
export async function ranking(context) {
  const { character, db } = await requireChatter(context);
  const params = new URL(context.request.url).searchParams;
  const asked = params.get('by');
  const orders = ordersNow();
  const by = Object.hasOwn(orders, asked) ? asked : 'level';
  const wanted = by === 'profession' ? params.get('profession') : null;
  const one = wanted && (wanted === CULTIVATION_ID || content().professionsById[wanted]) ? wanted : null;
  const askedClass = params.get('class');
  const classId = askedClass && content().classesById[askedClass] ? askedClass : null;
  const { order, where: orderWhere, join = '', tower, house } = one === CULTIVATION_ID ? CULTIVATION_ORDER : one ? professionOrder(one) : orders[by];
  const where = classId ? `${orderWhere} AND c.class_id = ?` : orderWhere;
  const ofClass = classId ? [classId] : [];
  const page = askedPage(context.request.url);
  const rowsFrom = (offset) =>
    db
      .prepare(
        `SELECT c.id, c.name, c.class_id, c.evolution, c.appearance, c.level, c.class_level, c.professions, c.cultivation_level, u.login, u.google_sub, u.chat_moderator, u.chat_veteran,
                c.cosmetics, c.title, c.achievements, ${tagAndCrestSql('c.id')} AS tag_and_crest, ${worldBossTitleSql} AS boss_title${tower ? `, ${towerFloor(tower)} AS floor` : ''}${house ? ', h.decor' : ''}
         FROM characters c JOIN users u ON u.id = c.user_id${join}
         WHERE c.${OWN_CHARACTERS}${where} ORDER BY ${order} LIMIT ? OFFSET ?`,
      )
      .bind(context.now, ...ofClass, page.limit, offset);
  const [first, own, counted] = await db.batch([
    rowsFrom(page.offset),
    db
      .prepare(`SELECT place FROM (SELECT c.id, ROW_NUMBER() OVER (ORDER BY ${order}) AS place FROM characters c${join} WHERE c.${OWN_CHARACTERS}${where}) WHERE id = ?`)
      .bind(...ofClass, character.id),
    db.prepare(`SELECT COUNT(*) AS total FROM characters c${join} WHERE c.${OWN_CHARACTERS}${where}`).bind(...ofClass),
  ]);
  const { total } = counted.results[0];
  let offset = page.offset;
  let rows = first;
  if (rows.results.length === 0 && offset > 0) {
    offset = lastOffset(total, page.limit);
    rows = await rowsFrom(offset).all();
  }
  return json({
    by,
    profession: one,
    // The class picked, or null for all of them.
    classId,
    // The professions to pick from under "Poziom Profesji", and the
    // Kultywacja after them, in the language of the request.
    ...(by === 'profession' && { professions: [...content().professions.map(({ id, name }) => ({ id, name })), { id: CULTIVATION_ID, name: t('Kultywacja') }] }),
    offset,
    limit: page.limit,
    total,
    rows: rows.results.map((row, index) => ({
      place: offset + index + 1,
      name: row.name,
      // The title of an achievement it wears (achievements.js, 1036.3 B).
      title: titleText(row),
      // The title of a fallen World Boss it wears for a week (1224 A).
      bossTitle: worldBossTitleText(row.boss_title, row.appearance),
      ...tagAndCrest(row.tag_and_crest),
      nameColor: nameColorOf(row.cosmetics),
      classId: row.class_id,
      // The evolution's name, a woman's for a female character.
      className: content().classesById[row.class_id] ? classNameOf({ classId: row.class_id, evolution: row.evolution, appearance: row.appearance }, content()) : row.class_id,
      level: row.level,
      classLevel: row.class_level,
      profession: one ? { id: one, level: one === CULTIVATION_ID ? row.cultivation_level : (JSON.parse(row.professions ?? '{}')[one]?.level ?? 0) } : highestProfession(JSON.parse(row.professions ?? '{}'), content()),
      ...(tower && { floor: Number(row.floor) }),
      ...(house && { decor: row.decor }),
      role: chatRole(context.env, row),
      ...veteranPart(context.env, row),
      own: row.id === character.id,
    })),
    place: own.results[0]?.place ?? null,
  });
}

// GET /api/friends: the friends, the invitations both ways and the
// Upominki waiting. With ?peek=1 (the online count's Znajomi, the
// Przymierze's invitations) only to look at the friends: without the
// Pojedynki towarzyskie, whose results it would mark seen while nothing
// shows them (the code review, #370).
export async function friendsView(context) {
  const { character, db } = await requireChatter(context);
  const peek = new URL(context.request.url).searchParams.get('peek') === '1';
  return json(await friendsOf(db, character.id, context.now, { duels: !peek }));
}

// A friend's dot in the Znajomi (the author: "statusu "online" "zajęty" i
// "offline" w Liście znajomych"): online while its player plays it and asked
// the server lately (as for a Wymiana, trades.js), busy while so but no trade
// can start now (away on an exploration or a work, in another trade, trades
// turned off or blocked between the two), offline otherwise, also when the
// character waits aside.
function friendStatus(row, now) {
  const { onlineSeconds } = content().community.trade;
  if (row.role !== 'player' || !((row.seen_at ?? 0) >= now - onlineSeconds * 1000)) return 'offline';
  return row.away || row.trading || row.trade_off || row.blocked ? 'busy' : 'online';
}

// A character in a row of the Znajomi: `id` its friendship's or
// invitation's, null for one the System suggests (none yet), and
// `characterId` its own, for a Wymiana.
const person = (row) => ({
  id: row.id,
  characterId: row.other,
  name: row.name,
  ...tagAndCrest(row.tag_and_crest),
  nameColor: nameColorOf(row.cosmetics),
  classId: row.class_id,
  level: row.level,
  classLevel: row.class_level,
});

async function friendsOf(db, id, now, { duels = true } = {}) {
  const day = today(now);
  const { proposalSeconds, idleMinutes } = content().community.trade;
  const viewer = '(SELECT user_id FROM characters WHERE id = ?)';
  const [rows, sent, waiting, claimed] = await db.batch([
    db
      .prepare(
        `SELECT f.id, f.character_id, f.friend_id, f.accepted_at, o.id AS other, o.name, o.class_id, o.level, o.class_level,
                o.role, o.cosmetics, o.prefs, u.seen_at, u.trade_off, ${tagAndCrestSql('o.id')} AS tag_and_crest,
                EXISTS (SELECT 1 FROM activities a WHERE a.character_id = o.id) AS away,
                EXISTS (SELECT 1 FROM trades t WHERE o.id IN (t.from_id, t.to_id)
                          AND ((t.state = 'proposed' AND t.created_at > ?) OR (t.state IN ('open', 'locked') AND t.updated_at > ?))) AS trading,
                EXISTS (SELECT 1 FROM trade_blocks b WHERE (b.user_id = o.user_id AND b.blocked_id = ${viewer}) OR (b.blocked_id = o.user_id AND b.user_id = ${viewer})) AS blocked,
                ${houseBuilt('o.id')} AS house
         FROM friends f JOIN characters o ON o.id = CASE WHEN f.character_id = ? THEN f.friend_id ELSE f.character_id END
         JOIN users u ON u.id = o.user_id
         WHERE (f.character_id = ? OR f.friend_id = ?) AND o.${OWN_CHARACTERS}
         ORDER BY o.level DESC, o.name_key`,
      )
      .bind(now - proposalSeconds * 1000, now - idleMinutes * 60000, id, id, id, id, id),
    db.prepare('SELECT receiver_id FROM gifts WHERE sender_id = ? AND day = ?').bind(id, day),
    db
      .prepare('SELECT sender_id, COUNT(*) AS count FROM gifts WHERE receiver_id = ? AND claimed_at IS NULL AND day >= ? GROUP BY sender_id')
      .bind(id, firstKept(now)),
    db.prepare('SELECT COUNT(*) AS count FROM gifts WHERE receiver_id = ? AND claimed_day = ?').bind(id, day),
  ]);
  const sentTo = new Set(sent.results.map((row) => row.receiver_id));
  const from = new Map(waiting.results.map((row) => [row.sender_id, row.count]));
  const pending = rows.results.filter((row) => row.accepted_at === null);
  const { max } = content().community.friends;
  const { claimsPerDay } = content().community.gift;
  return {
    // The friends by their level, the highest first, and of one level by
    // name, each with when its player last had the game open (the author,
    // 10.11.2026: „Sortowanie listy znajomych po poziomach oraz wskazywanie
    // u każdego kiedy ostatnio był online.”): the account's seen_at, which
    // its dot follows too, null for one never seen since it was kept. And
    // whether it has the Arena, for a Pojedynek towarzyski (`duels`), and a
    // Chata to look into (`house`).
    friends: rows.results
      .filter((row) => row.accepted_at !== null)
      .map((row) => ({ ...person(row), status: friendStatus(row, now), lastSeen: row.seen_at ?? null, sentToday: sentTo.has(row.other), waiting: from.get(row.other) ?? 0, ...(duelsOn() && { duels: rowUnlocked('arena', row) }), ...(houseOn() && { house: houseStands(row.house, now) }) })),
    incoming: pending.filter((row) => row.friend_id === id).map(person),
    outgoing: pending.filter((row) => row.character_id === id).map(person),
    gifts: {
      waiting: [...from.values()].reduce((sum, count) => sum + count, 0),
      claimedToday: claimed.results[0].count,
      claimsPerDay,
    },
    max,
    // The Pojedynki towarzyskie (friend-duels.js), where they are on.
    ...(duels && duelsOn() && { duels: await duelsOf(db, id, now) }),
  };
}

// The invitations and the Upominki that wait for a character, for the light
// on the Społeczność tab (chat.js; friendNews asks for them, friendsWaiting
// reads its row): only as many Upominki as it may still
// collect today, and the friends it has not sent one to today (the author:
// "że są upominki do wysłania/odebrania"); and the Pojedynki towarzyskie
// waiting for its eye (friend-duels.js).
export function friendNews(db, id, now) {
  const day = today(now);
  return db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM friends WHERE friend_id = ? AND accepted_at IS NULL) AS invites,
              (SELECT COUNT(*) FROM gifts WHERE receiver_id = ? AND claimed_at IS NULL AND day >= ?) AS waiting,
              (SELECT COUNT(*) FROM gifts WHERE receiver_id = ? AND claimed_day = ?) AS claimed,
              (SELECT COUNT(*) FROM friends f JOIN characters o ON o.id = CASE WHEN f.character_id = ? THEN f.friend_id ELSE f.character_id END
               WHERE (f.character_id = ? OR f.friend_id = ?) AND f.accepted_at IS NOT NULL AND o.${OWN_CHARACTERS}
                 AND NOT EXISTS (SELECT 1 FROM gifts g WHERE g.sender_id = ? AND g.receiver_id = o.id AND g.day = ?)) AS unsent`,
    )
    .bind(id, id, firstKept(now), id, day, id, id, id, id, day);
}
// `friendDuels`: the challenges to a duel to answer and the duels' results
// not seen (duelNews in friend-duels.js; the chat's check also tells the card
// matches, `duel`).
export const friendsWaiting = (row, friendDuels) => ({
  invites: row.invites,
  gifts: Math.min(row.waiting, Math.max(0, content().community.gift.claimsPerDay - row.claimed)),
  unsent: row.unsent,
  friendDuels,
});

// How the other character stands to this one, for its profile.
export async function relationTo(db, id, otherId, now) {
  if (id === otherId) return { state: 'self' };
  const row = await db
    .prepare(
      `SELECT id, character_id, accepted_at, EXISTS (SELECT 1 FROM gifts WHERE sender_id = ?1 AND receiver_id = ?2 AND day = ?3) AS sent
       FROM friends WHERE (character_id = ?1 AND friend_id = ?2) OR (character_id = ?2 AND friend_id = ?1)`,
    )
    .bind(id, otherId, today(now))
    .first();
  if (!row) return null;
  if (row.accepted_at !== null) return { state: 'friends', id: row.id, sentToday: row.sent === 1 };
  return { state: row.character_id === id ? 'sent' : 'received', id: row.id };
}

// SQL for how many friends a character has (`who`: the column with its id),
// for the character `?` (its id bound twice), and how many of its
// invitations wait (its id once).
const friendsCount = (who) => `(SELECT COUNT(*) FROM friends WHERE (character_id = ${who} OR friend_id = ${who}) AND accepted_at IS NOT NULL)`;
const FRIENDS = friendsCount('?');
const SENT = '(SELECT COUNT(*) FROM friends WHERE character_id = ? AND accepted_at IS NULL)';

const friendCount = (db, id) => db.prepare(`SELECT ${FRIENDS} AS count`).bind(id, id).first();

// POST /api/friends/invite { name }: an invitation to that character, which
// accepts it in its Znajomi. One the other character sent first is accepted.
export async function inviteFriend(context) {
  const { session, character, db } = await requireChatter(context);
  const body = await readJson(context.request);
  const target = await db
    .prepare(`SELECT id, user_id, name, level FROM characters WHERE name_key = ? AND ${OWN_CHARACTERS}`)
    .bind(String(body.name ?? '').toLowerCase())
    .first();
  if (!target) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci.');
  if (target.id === character.id) throw new ApiError(400, 'self', 'Siebie nie zaprosisz.');
  // Nor another character of the same account: an Upominek between them
  // would be a trade (the author's 177 A).
  if (target.user_id === session.userId) throw new ApiError(400, 'self', `${target.name} to Twoja postać. Swoich postaci nie zaprosisz.`);
  if (!isUnlocked('community', target.level, content())) {
    throw new ApiError(409, 'locked', `${target.name} nie ma jeszcze zakładki Gracze. Otworzy się na ${content().unlocksById.community.level}. poziomie.`);
  }
  // Refused when either of the two has hidden the other in the chat, as an
  // invitation to a guild or a party is (the author's 921 A, 13.11.2026: a
  // hidden player could invite again after every "Odrzuć").
  const blocked = await db
    .prepare('SELECT 1 FROM chat_blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)')
    .bind(target.user_id, session.userId, session.userId, target.user_id)
    .first();
  if (blocked) throw new ApiError(409, 'blocked', `${target.name} nie przyjmuje teraz zaproszeń od Ciebie.`);
  const existing = await db
    .prepare('SELECT id, character_id, accepted_at FROM friends WHERE (character_id = ? AND friend_id = ?) OR (character_id = ? AND friend_id = ?)')
    .bind(character.id, target.id, target.id, character.id)
    .first();
  if (existing?.accepted_at) throw new ApiError(409, 'friends', `${target.name} jest już wśród Twoich znajomych.`);
  if (existing?.character_id === character.id) throw new ApiError(409, 'invited', `Zaproszenie dla postaci ${target.name} już czeka.`);
  if (existing) return accept(context, db, character.id, existing.id);
  const { max } = content().community.friends;
  // The friends and invitations are counted in the write itself, so two
  // invitations sent at the same moment never go past the cap (the code
  // review: both were counted before either was written). One sent twice at
  // once goes once, and the second tap hears it waits. Nor does one go to a
  // character whose list is full, which could not accept it (the author,
  // 14.11.2026: „Niech nie da się dodawać do znajomych kogoś kto ma pełną
  // listę”).
  const sent = await db
    .prepare(`INSERT OR IGNORE INTO friends (character_id, friend_id, created_at) SELECT ?, ?, ? WHERE ${FRIENDS} + ${SENT} < ? AND ${FRIENDS} < ?`)
    .bind(character.id, target.id, context.now, character.id, character.id, character.id, max, target.id, target.id, max)
    .run();
  if (sent.meta.changes !== 1) {
    const waiting = await db.prepare('SELECT 1 AS waiting FROM friends WHERE character_id = ? AND friend_id = ?').bind(character.id, target.id).first();
    if (waiting) throw new ApiError(409, 'invited', `Zaproszenie dla postaci ${target.name} już czeka.`);
    const [own, theirs] = await Promise.all([
      db.prepare(`SELECT ${FRIENDS} + ${SENT} AS count`).bind(character.id, character.id, character.id).first(),
      friendCount(db, target.id),
    ]);
    if (own.count < max && theirs.count >= max) throw new ApiError(409, 'full', `${target.name} ma już ${max} znajomych.`);
    throw new ApiError(409, 'full', `Masz już ${max} znajomych i zaproszeń. Usuń kogoś, żeby zaprosić nową postać.`);
  }
  return json({ ...(await friendsOf(db, character.id, context.now)), text: t('Zaproszenie wysłane. {name} przyjmie je w Znajomych.', { name: target.name }) });
}

const DAY = 24 * 60 * 60 * 1000;
// How many characters the draw of the Propozycje Systemu takes for each it
// shows: those with a full list are dropped after it.
const SUGGESTIONS_DRAWN = 3;

// GET /api/friends/suggestions: { suggestions }, the Propozycje Systemu in
// the Znajomi (1455; the author, 3.12.2026: „Dodaj funkcje proponowania
// losowych osób z gry przez System w liście znajomych”): up to
// friends.suggestions.count characters at random that the character may
// invite now and that could accept. Each is one a player plays now (not set
// aside), whose account had the game open within activeDays days
// (users.seen_at), with the Społeczność open, of another account, neither a
// friend nor invited either way, neither of the two players hiding the
// other in the chat (as inviteFriend refuses) and with a free place on its
// list. Each comes as a row of the Znajomi, with its last time online and
// `online` while its player plays now. None while the character's own
// friends and invitations fill its list. Nothing is kept: each call draws
// anew. Only the draw goes over all the active players: the accounts seen
// within the days by users_seen, the CROSS JOIN keeping them the outer loop
// (SQLite's planner otherwise may walk every account's played character),
// and the character each plays by characters_user; the lists are counted
// for the few drawn, SUGGESTIONS_DRAWN times as many as shown, and the full
// ones dropped.
export async function friendSuggestions(context) {
  const { session, character, db } = await requireChatter(context);
  const { max, suggestions } = content().community.friends;
  const own = await db.prepare(`SELECT ${FRIENDS} + ${SENT} AS count`).bind(character.id, character.id, character.id).first();
  if (own.count >= max) return json({ suggestions: [] });
  const rows = (
    await db
      .prepare(
        `SELECT NULL AS id, c.id AS other, c.name, c.class_id, c.level, c.class_level, c.cosmetics, u.seen_at, ${tagAndCrestSql('c.id')} AS tag_and_crest
         FROM (SELECT p.id, RANDOM() AS draw FROM users a CROSS JOIN characters p ON p.user_id = a.id AND p.role = 'player'
               WHERE a.seen_at >= ? AND a.id <> ? AND p.level >= ?
                 AND p.id NOT IN (SELECT friend_id FROM friends WHERE character_id = ? UNION ALL SELECT character_id FROM friends WHERE friend_id = ?)
                 AND a.id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ? UNION ALL SELECT user_id FROM chat_blocks WHERE blocked_id = ?)
               ORDER BY draw LIMIT ?) AS drawn
         JOIN characters c ON c.id = drawn.id JOIN users u ON u.id = c.user_id
         WHERE ${friendsCount('c.id')} < ?
         ORDER BY drawn.draw LIMIT ?`,
      )
      .bind(
        context.now - suggestions.activeDays * DAY,
        session.userId,
        // The level the Społeczność opens at, as isUnlocked('community') checks.
        content().unlocksById.community.level,
        character.id,
        character.id,
        session.userId,
        session.userId,
        suggestions.count * SUGGESTIONS_DRAWN,
        max,
        suggestions.count,
      )
      .all()
  ).results;
  const { onlineSeconds } = content().community.trade;
  return json({
    suggestions: rows.map((row) => ({ ...person(row), lastSeen: row.seen_at, online: row.seen_at >= context.now - onlineSeconds * 1000 })),
  });
}

// POST /api/friends/accept { id }: an invitation to this character accepted.
export async function acceptFriend(context) {
  const { character, db } = await requireChatter(context);
  const body = await readJson(context.request);
  return accept(context, db, character.id, Number(body.id));
}

async function accept(context, db, id, friendshipId) {
  const row = await db
    .prepare('SELECT f.id, f.character_id, c.name FROM friends f JOIN characters c ON c.id = f.character_id WHERE f.id = ? AND f.friend_id = ? AND f.accepted_at IS NULL')
    .bind(friendshipId, id)
    .first();
  if (!row) throw new ApiError(404, 'no_invitation', 'Tego zaproszenia już nie ma.');
  const { max } = content().community.friends;
  // Both lists are counted in the write itself, so two invitations accepted
  // at the same moment never take either past the cap (the code review:
  // both were counted before either was written). Refused, it says why as
  // before; accepted meanwhile by a second tap, it is accepted.
  const accepted = await db
    .prepare(`UPDATE friends SET accepted_at = ? WHERE id = ? AND accepted_at IS NULL AND ${FRIENDS} < ? AND ${FRIENDS} < ?`)
    .bind(context.now, row.id, id, id, max, row.character_id, row.character_id, max)
    .run();
  const stored = accepted.meta.changes === 1 ? null : await db.prepare('SELECT accepted_at FROM friends WHERE id = ?').bind(row.id).first();
  if (accepted.meta.changes !== 1 && (stored?.accepted_at ?? null) === null) {
    const [own, theirs] = await Promise.all([friendCount(db, id), friendCount(db, row.character_id)]);
    if (own.count >= max) throw new ApiError(409, 'full', `Masz już ${max} znajomych. Usuń kogoś, żeby przyjąć zaproszenie.`);
    if (theirs.count >= max) throw new ApiError(409, 'full', `${row.name} ma już ${max} znajomych.`);
    throw new ApiError(404, 'no_invitation', 'Tego zaproszenia już nie ma.');
  }
  return json({ ...(await friendsOf(db, id, context.now)), text: t('{name} jest teraz wśród Twoich znajomych.', { name: row.name }) });
}

// POST /api/friends/remove { id }: a friendship ended, or an invitation
// declined or taken back; { ids }: several at once („Usuń kilku” over the
// list of friends, screens/friends.js).
export async function removeFriend(context) {
  const { character, db } = await requireChatter(context);
  const { id, ids } = await readJson(context.request);
  const ended = (Array.isArray(ids) ? ids.slice(0, content().community.friends.max) : [id]).map(Number);
  await db
    .prepare('DELETE FROM friends WHERE id IN (SELECT value FROM json_each(?)) AND (character_id = ? OR friend_id = ?)')
    .bind(JSON.stringify(ended), character.id, character.id)
    .run();
  return json(await friendsOf(db, character.id, context.now));
}

// POST /api/friends/gift { id }: today's Upominek to that friend, its reward
// rolled for the friend's level now (no higher than the sender's below the
// Wymiana's level: giftLevel, the author's 834 A).
export async function sendGift(context) {
  const { character, db } = await requireChatter(context);
  const body = await readJson(context.request);
  const row = await db
    .prepare(
      `SELECT o.id, o.name, o.level FROM friends f JOIN characters o ON o.id = CASE WHEN f.character_id = ? THEN f.friend_id ELSE f.character_id END
       WHERE f.id = ? AND (f.character_id = ? OR f.friend_id = ?) AND f.accepted_at IS NOT NULL AND o.${OWN_CHARACTERS}`,
    )
    .bind(character.id, Number(body.id), character.id, character.id)
    .first();
  if (!row) throw new ApiError(404, 'no_friend', 'Tej postaci nie ma wśród Twoich znajomych.');
  const [first, second] = crypto.getRandomValues(new Uint32Array(2));
  const reward = giftReward(giftLevel(character.level, row.level, content()), [first / 2 ** 32, second / 2 ** 32], content());
  const result = await db
    .prepare('INSERT OR IGNORE INTO gifts (sender_id, receiver_id, day, created_at, reward) VALUES (?, ?, ?, ?, ?)')
    .bind(character.id, row.id, today(context.now), context.now, JSON.stringify(reward))
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'sent', `Dziś ${row.name} ma już od Ciebie ${content().community.gift.name}. Kolejny jutro.`);
  return json({ ...(await friendsOf(db, character.id, context.now)), text: t('{gift} wysłany: {name} odbierze go w Znajomych.', { gift: content().community.gift.name, name: row.name }) });
}

// POST /api/friends/gift-all: today's Upominek to every friend not given
// one today, each rolled as sendGift rolls it (the author: "Powinna
// być funkcja Wyślij wszystkie w Upominkach tak jak Odbierz wszystkie").
// INSERT OR IGNORE: one sent at the same moment by hand is not sent twice.
export async function sendAllGifts(context) {
  const { character, db } = await requireChatter(context);
  const day = today(context.now);
  const rows = (
    await db
      .prepare(
        `SELECT o.id, o.level FROM friends f JOIN characters o ON o.id = CASE WHEN f.character_id = ? THEN f.friend_id ELSE f.character_id END
         WHERE (f.character_id = ? OR f.friend_id = ?) AND f.accepted_at IS NOT NULL AND o.${OWN_CHARACTERS}
           AND NOT EXISTS (SELECT 1 FROM gifts g WHERE g.sender_id = ? AND g.receiver_id = o.id AND g.day = ?)`,
      )
      .bind(character.id, character.id, character.id, character.id, day)
      .all()
  ).results;
  if (rows.length === 0) throw new ApiError(409, 'sent', `Dziś każdy znajomy dostał już od Ciebie ${content().community.gift.name}. Kolejne jutro.`);
  const results = await db.batch(
    rows.map((row) => {
      const [first, second] = crypto.getRandomValues(new Uint32Array(2));
      const reward = giftReward(giftLevel(character.level, row.level, content()), [first / 2 ** 32, second / 2 ** 32], content());
      return db
        .prepare('INSERT OR IGNORE INTO gifts (sender_id, receiver_id, day, created_at, reward) VALUES (?, ?, ?, ?, ?)')
        .bind(character.id, row.id, day, context.now, JSON.stringify(reward));
    }),
  );
  const sent = results.reduce((sum, result) => sum + result.meta.changes, 0);
  return json({ ...(await friendsOf(db, character.id, context.now)), sent });
}

// POST /api/friends/claim: the waiting Upominki collected, as many as today
// still allows, oldest first. One statement takes them and the next pays
// what they hold, so two taps at once cannot take more.
export async function claimGifts(context) {
  const { session, character, db } = await requireChatter(context);
  const now = context.now;
  const day = today(now);
  const { claimsPerDay } = content().community.gift;
  const token = crypto.randomUUID();
  const ids = content().resources.map((resource) => resource.id);
  const path = (id) => `$."${id}"`;
  const sum = (field) => `(SELECT COALESCE(SUM(json_extract(reward, '${field}')), 0) FROM gifts WHERE claim_token = ?)`;
  const resources = ids.reduce((sql, id) => `json_set(${sql}, '${path(id)}', COALESCE(json_extract(resources, '${path(id)}'), 0) + ${sum(`$.resources.${path(id).slice(2)}`)})`, "COALESCE(resources, '{}')");
  await db.batch([
    db
      .prepare(
        `UPDATE gifts SET claimed_at = ?, claimed_day = ?, claim_token = ?
         WHERE id IN (SELECT id FROM gifts WHERE receiver_id = ? AND claimed_at IS NULL AND day >= ? ORDER BY id
                      LIMIT MAX(0, ? - (SELECT COUNT(*) FROM gifts WHERE receiver_id = ? AND claimed_day = ?)))`,
      )
      .bind(now, day, token, character.id, firstKept(now), claimsPerDay, character.id, day),
    db
      .prepare(`UPDATE characters SET time_points = time_points + ${sum('$.timePoints')}, gold = gold + ${sum('$.gold')}, resources = ${resources}, version = version + 1 WHERE id = ?`)
      .bind(token, token, ...ids.map(() => token), character.id),
    // What can no longer be collected, and what was collected before today
    // and sent before it: today's still count toward both days' limits.
    db
      .prepare('DELETE FROM gifts WHERE receiver_id = ? AND ((claimed_at IS NULL AND day < ?) OR (claimed_at IS NOT NULL AND day < ? AND claimed_day < ?))')
      .bind(character.id, firstKept(now), day, day),
  ]);
  const taken = (await db.prepare('SELECT reward FROM gifts WHERE claim_token = ?').bind(token).all()).results.map((row) => JSON.parse(row.reward));
  if (taken.length === 0) {
    const done = await db.prepare('SELECT COUNT(*) AS count FROM gifts WHERE receiver_id = ? AND claimed_day = ?').bind(character.id, day).first();
    if (done.count >= claimsPerDay) throw new ApiError(409, 'limit', `Dziś odebrano już ${claimsPerDay} upominków. Kolejne od północy.`);
    throw new ApiError(409, 'none', 'Żaden upominek nie czeka.');
  }
  const reward = { count: taken.length, timePoints: 0, gold: 0, resources: {} };
  for (const gift of taken) {
    reward.timePoints += gift.timePoints;
    reward.gold += gift.gold;
    for (const [id, amount] of Object.entries(gift.resources)) reward.resources[id] = (reward.resources[id] ?? 0) + amount;
  }
  return json({
    reward,
    character: characterView(await loadPlayer(db, session.userId), now),
    ...(await friendsOf(db, character.id, now)),
  });
}
