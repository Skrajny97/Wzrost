// Applying to a Gildia (the author, 22.12.2026: „Zrób też opcję aplikowania do
// Gildii, bo można tylko kogoś zaprosić póki co”; mock-ups 3243, 3244 A;
// DECISIONS.md, "Zgłoszenia do gildii"). A character in no guild finds the guilds
// that take people, or any guild's card (from the Ranking or a character's
// card), and applies, with a few words of its own if it likes. The guild's leader
// or a deputy, or whoever else has the right to take people in ("recruit",
// guild-rights.js), accepts it, and it is in at once, or refuses it, and it may ask
// that guild again after `againDays`. Inviting stays as it is (guilds.js); the
// two meet: to apply where an invitation waits, or to invite one who applied, is
// to join.
//
// A character has at most `atOnce` applications waiting and a guild at most
// `waitingMost`, each for `days`; the writes hold both, so two at the same moment
// never pass them. A character that joins any guild, or founds one, has none
// waiting any more.
//
// The words are a message of the chat in a channel of the guild's own that no
// tab shows (apply:<id>): refused, cleaned and starred as any other (chat-guard.js),
// reported to the moderation and hidden in the same way. They go with the
// application, but for a reported one, which waits for the moderation.

import { classNameOf, isUnlocked, powerJudge } from '../engine/index.js';
import { PHONES } from './apns.js';
import { assertion, atomically } from './atomic.js';
import { engineCharacter, requirePlayer, simpleOn } from './characters.js';
import { playersText } from './chat-guard.js';
import { chatRole, mutedText } from './chat.js';
import { content } from './content.js';
import { nameColorOf } from './cosmetics.js';
import { descriptionView, guildDescriptionAsked } from './descriptions.js';
import { guildPeopleOn } from './features.js';
import { weekStanding } from './guild-fame.js';
import { mayIn, mayNow, maySql, stillMay } from './guild-rights.js';
import { crestOf } from './tag-and-crest.js';
import { guildAnswer, guildOf, guildWithRight, joinGuild, memberCaps } from './guilds.js';
import { ApiError, json, readJson } from './http.js';
import { accountLanguage, runInLanguage, t } from './i18n.js';

const DAY = 24 * 60 * 60 * 1000;
const rules = () => content().guilds.applications;

// The channel of the words of a guild's applications.
const APPLY = 'apply';
const applyChannel = (guildId) => `${APPLY}:${guildId}`;

// An application still waiting (`a`), made after what the bound value says.
const WAITING = 'a.refused_at IS NULL AND a.accepted_at IS NULL AND a.created_at > ?';
const waitingSince = (now) => now - rules().days * DAY;
const refusedSince = (now) => now - rules().againDays * DAY;

// The words that belong to no application any more, of the character or of all;
// a reported one stays until the moderation decides.
const wordsSwept = (db, characterId = null) =>
  db
    .prepare(
      `DELETE FROM chat_messages WHERE channel LIKE '${APPLY}:%'${characterId === null ? '' : ' AND character_id = ?'}
         AND NOT EXISTS (SELECT 1 FROM guild_applications a WHERE a.message_id = chat_messages.id)
         AND id NOT IN (SELECT message_id FROM chat_reports WHERE closed_at IS NULL)`,
    )
    .bind(...(characterId === null ? [] : [characterId]));

// The statements after a character has come into a guild at `now`, whichever way:
// nothing of its waits elsewhere, and the application that brought it in
// (`guildId`) keeps when, for its phone (applicationNotices). They do nothing
// while it is in none.
export const applicationsClosed = (db, characterId, now, guildId = 0) => {
  const inside = 'EXISTS (SELECT 1 FROM guild_members m WHERE m.character_id = guild_applications.character_id)';
  return [
    db.prepare(`UPDATE guild_applications SET accepted_at = ?, message_id = NULL WHERE character_id = ? AND guild_id = ? AND refused_at IS NULL AND accepted_at IS NULL AND ${inside}`).bind(now, characterId, guildId),
    db.prepare(`DELETE FROM guild_applications WHERE character_id = ? AND refused_at IS NULL AND accepted_at IS NULL AND ${inside}`).bind(characterId),
    wordsSwept(db, characterId),
  ];
};

// The statement that a character's applications go with it, or a guild's with
// the guild (guildRemoval in guilds.js, after its members went).
export const applicationsOf = (db, characters, binds) => db.prepare(`DELETE FROM guild_applications WHERE character_id IN (${characters})`).bind(...binds);
export const applicationsOfGoneGuilds = (db) => db.prepare('DELETE FROM guild_applications WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)');

// The cron (index.js), at the top of every hour: the applications past their
// time go, with their words.
export async function sweepApplications(db, now) {
  if (new Date(now).getUTCMinutes() !== 0) return;
  await db.batch([
    db
      .prepare('DELETE FROM guild_applications WHERE (refused_at IS NULL AND accepted_at IS NULL AND created_at <= ?) OR refused_at <= ? OR accepted_at <= ?')
      .bind(waitingSince(now), refusedSince(now), now - DAY),
    wordsSwept(db),
  ]);
}

// --- The player who applies --------------------------------------------------

async function requireApplicant(context) {
  const found = await requirePlayer(context);
  if (!isUnlocked('community', found.player.row.level, content())) throw new ApiError(403, 'locked', `Gildie odblokujesz na poziomie postaci ${content().unlocksById.community.level}.`);
  return { ...found, db: context.env.DB };
}

const guildIdOf = (value) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, 'invalid_guild', 'Nie ma takiej gildii.');
  return id;
};

// The character's applications for its page: those waiting, with till when, and
// the refused ones, with when it may ask again, the newest first.
export async function applicationsView(db, characterId, now) {
  const { results } = await db
    .prepare(
      `SELECT a.guild_id, a.created_at, a.refused_at, g.name, g.tag, g.crest FROM guild_applications a JOIN guilds g ON g.id = a.guild_id
       WHERE a.character_id = ? AND a.accepted_at IS NULL AND ((a.refused_at IS NULL AND a.created_at > ?) OR a.refused_at > ?)
       ORDER BY a.refused_at IS NOT NULL, a.created_at DESC`,
    )
    .bind(characterId, waitingSince(now), refusedSince(now))
    .all();
  return {
    atOnce: rules().atOnce,
    own: results.map((row) => ({ guildId: row.guild_id, name: row.name, tag: row.tag, ...crestOf(row), ...(row.refused_at === null ? { until: row.created_at + rules().days * DAY } : { again: row.refused_at + rules().againDays * DAY }) })),
  };
}

// Whether the account may write in the chat, and so add its words: 'open', or why
// not.
const wordState = (account, now) => (account.chat_muted_until > now ? 'muted' : account.chat_rules_at ? 'open' : 'rules');
const accountOf = (db, userId) => db.prepare('SELECT login, google_sub, chat_moderator, chat_rules_at, chat_muted_until FROM users WHERE id = ?').bind(userId).first();

// What the guilds are to one of the account `userId` who may apply (`g`): how many
// members and how many applications waiting; whether a leader or a deputy, or whoever
// else accepts them, of another account played lately (`led`: any at all of another
// account), and whether its leader and the player hide one another in the chat, as an
// invitation between them would not go either (inviteToGuild). The columns, and the
// values they take before the others of the query.
function guildState(userId, now) {
  const accepts = maySql('recruit', now);
  return {
    sql: `
  (SELECT COUNT(*) FROM guild_members m WHERE m.guild_id = g.id) AS members,
  (SELECT COUNT(*) FROM guild_applications a WHERE a.guild_id = g.id AND ${WAITING}) AS waiting,
  EXISTS (SELECT 1 FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = g.id AND ${accepts.sql} AND c.user_id != ?) AS led,
  EXISTS (SELECT 1 FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = g.id AND ${accepts.sql} AND c.user_id != ? AND c.seen_at > ?) AS awake,
  EXISTS (SELECT 1 FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN chat_blocks b ON (b.user_id = c.user_id AND b.blocked_id = ?) OR (b.user_id = ? AND b.blocked_id = c.user_id)
          WHERE m.guild_id = g.id AND m.role = 'leader') AS hidden`,
    binds: [waitingSince(now), ...accepts.binds, userId, ...accepts.binds, userId, now - rules().quietDays * DAY, userId, userId],
  };
}

// Why the character cannot apply to a guild now, or null: the first of what
// stands in the way. `row`: the guild with guildState; `cap` its memberCap;
// `own` the character's applications (applicationsView).
function refusal(row, cap, own, level, now) {
  const mine = own.find((one) => one.guildId === row.id);
  if (mine?.until) return { state: 'waiting', until: mine.until };
  if (mine?.again) return { state: 'refused', again: mine.again };
  if (!row.applications) return { state: 'closed' };
  if (row.hidden) return { state: 'hidden' };
  if (!row.led) return { state: 'own' };
  if (!row.awake) return { state: 'asleep' };
  if (row.members >= cap) return { state: 'full' };
  if (level < row.applications_from) return { state: 'level' };
  if (row.waiting >= rules().waitingMost) return { state: 'crowded' };
  if (own.filter((one) => one.until > now).length >= rules().atOnce) return { state: 'limit' };
  return null;
}

// GET /api/guild/recruiting?offset=…: the guilds this character may apply to now,
// those with the most Sława of this week and the last first, a page of them.
export async function getRecruiting(context) {
  const { session, player, db } = await requireApplicant(context);
  const { row } = player;
  const { now } = context;
  const { page } = rules();
  const own = (await applicationsView(db, row.id, now)).own;
  // Those it asked already are out; so many waiting that it may ask no other does
  // not empty the list.
  const asked = own.map((one) => one.guildId);
  const state = guildState(session.userId, now);
  const { results } = await db
    .prepare(`SELECT g.id, g.name, g.tag, g.crest, g.applications, g.applications_from, ${state.sql} FROM guilds g WHERE g.applications = 1 AND g.applications_from <= ? AND g.id NOT IN (SELECT value FROM json_each(?))`)
    .bind(...state.binds, row.level, JSON.stringify(asked))
    .all();
  const caps = await memberCaps(db, results.map((guild) => guild.id));
  const standing = await weekStanding(db, now);
  const fame = (id) => (standing.get(id)?.fame ?? 0) + (standing.get(id)?.before ?? 0);
  const open = results.filter((guild) => refusal(guild, caps.get(guild.id), [], row.level, now) === null).sort((a, b) => fame(b.id) - fame(a.id) || a.id - b.id);
  const offset = Math.max(0, Math.trunc(Number(new URL(context.request.url).searchParams.get('offset')) || 0));
  return json({
    guilds: open.slice(offset, offset + page).map((guild) => ({ id: guild.id, name: guild.name, tag: guild.tag, ...crestOf(guild), members: guild.members, size: caps.get(guild.id), from: guild.applications_from })),
    offset,
    total: open.length,
  });
}

// GET /api/guild/card?id=…: a guild as anyone sees it, with whether this character
// may apply to it and, where not, why (refusal; `member` of it, or `elsewhere` in
// another guild; `invited`, to join at once).
export async function getGuildCard(context) {
  const { session, player, db } = await requireApplicant(context);
  const { row } = player;
  const { now } = context;
  const id = guildIdOf(new URL(context.request.url).searchParams.get('id'));
  const state = guildState(session.userId, now);
  const [found, leaders, invited, described] = await db.batch([
    db.prepare(`SELECT g.id, g.name, g.tag, g.crest, g.applications, g.applications_from, ${state.sql} FROM guilds g WHERE g.id = ?`).bind(...state.binds, id),
    db.prepare("SELECT c.name FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? AND m.role = 'leader'").bind(id),
    db.prepare('SELECT 1 FROM guild_invites WHERE guild_id = ? AND character_id = ?').bind(id, row.id),
    guildDescriptionAsked(db, id, session.userId),
  ]);
  const guild = found.results[0];
  if (!guild) throw new ApiError(404, 'no_guild', 'Tej gildii już nie ma.');
  const [mine, view, standing, cap, account] = [
    await guildOf(db, row.id),
    await applicationsView(db, row.id, now),
    (await weekStanding(db, now)).get(id),
    (await memberCaps(db, [id])).get(id),
    await accountOf(db, session.userId),
  ];
  const stands = mine
    ? { state: mine.id === id ? 'member' : 'elsewhere' }
    : invited.results.length > 0
      ? { state: guild.members >= cap ? 'full' : 'invited' }
      : (refusal(guild, cap, view.own, row.level, now) ?? { state: 'open', word: wordState(account, now) });
  return json({
    guild: { id, name: guild.name, tag: guild.tag, ...crestOf(guild), members: guild.members, size: cap, from: guild.applications_from, open: guild.applications === 1, leader: leaders.results[0]?.name ?? null, fame: standing?.fame ?? 0, place: standing?.place ?? null, description: descriptionView(described.results[0], { env: context.env, userId: session.userId, links: mine?.id === id }) },
    ...stands,
    level: row.level,
    rules: { atOnce: rules().atOnce, days: rules().days, wordLength: rules().wordLength, quietDays: rules().quietDays },
  });
}

// What each thing in the way says when the character applies all the same.
function refusedError({ state }, guild, cap) {
  const { atOnce, quietDays } = rules();
  const ranked = guildPeopleOn() && content().guilds.people.ranks.elsewhere;
  if (state === 'refused') return new ApiError(409, 'refused', 'Ta gildia niedawno odmówiła. Spróbuj w innej albo wróć za kilka dni.');
  if (state === 'closed') return new ApiError(409, 'closed', 'Ta gildia nie przyjmuje teraz zgłoszeń.');
  if (state === 'hidden') return new ApiError(409, 'hidden', 'Ta gildia nie przyjmuje teraz Twoich zgłoszeń.');
  if (state === 'own') return new ApiError(409, 'own', ranked ? ranked.applyOwn : 'Tę gildię prowadzą tylko Twoje postacie, więc nie ma kto przyjąć zgłoszenia.');
  if (state === 'asleep') return new ApiError(409, 'asleep', ranked ? ranked.applyAsleep.replace('{days}', String(quietDays)) : `Nikt z prowadzących tę gildię nie grał od ${quietDays} dni, więc nikt by nie odpowiedział.`);
  if (state === 'full') return new ApiError(409, 'full', `Gildia jest pełna: ${cap} postaci.`);
  if (state === 'level') return new ApiError(409, 'level', `Ta gildia przyjmuje od ${guild.applications_from}. poziomu postaci.`);
  if (state === 'crowded') return new ApiError(409, 'crowded', 'Ta gildia ma teraz dużo zgłoszeń. Spróbuj za kilka dni.');
  return new ApiError(409, 'limit', `Masz już ${atOnce} zgłoszenia. Wycofaj któreś, żeby zgłosić się tutaj.`);
}

// POST /api/guild/apply { guildId, word }: the character applies to a guild. A
// second tap finds the first's application and is as good as it; where an
// invitation of the guild waits, it joins.
export async function applyToGuild(context) {
  const { session, player, db } = await requireApplicant(context);
  const { row } = player;
  const { now } = context;
  const body = await readJson(context.request);
  const id = guildIdOf(body.guildId);
  if (await guildOf(db, row.id)) throw new ApiError(409, 'in_guild', 'Najpierw opuść swoją gildię.');
  const state = guildState(session.userId, now);
  const read = () => db.prepare(`SELECT g.id, g.name, g.applications, g.applications_from, ${state.sql} FROM guilds g WHERE g.id = ?`).bind(...state.binds, id).first();
  const guild = await read();
  if (!guild) throw new ApiError(404, 'no_guild', 'Tej gildii już nie ma.');
  if (await db.prepare('SELECT 1 FROM guild_invites WHERE guild_id = ? AND character_id = ?').bind(id, row.id).first()) {
    await joinGuild(db, id, row, now);
    return guildAnswer(db, row.id, now, { joined: true, text: t('Jesteś w gildii. Jej kanał czeka w Czacie, w zakładce „Gildia”.') });
  }
  const cap = (await memberCaps(db, [id])).get(id);
  const sent = () => guildAnswer(db, row.id, now, { text: t('Zgłoszenie wysłane do gildii {name}.', { name: guild.name }) });
  const stands = refusal(guild, cap, (await applicationsView(db, row.id, now)).own, row.level, now);
  if (stands?.state === 'waiting') return sent();
  if (stands) throw refusedError(stands, guild, cap);
  const channel = applyChannel(id);
  const word = await wordOf(context, session.userId, row, channel, body.word);
  const made = 'EXISTS (SELECT 1 FROM guild_applications WHERE guild_id = ? AND character_id = ? AND created_at = ? AND message_id IS NULL)';
  const [, written] = await db.batch([
    // What is left of an earlier one gives way: past its time, or accepted by a
    // guild it has left since.
    db
      .prepare('DELETE FROM guild_applications WHERE guild_id = ? AND character_id = ? AND (accepted_at IS NOT NULL OR refused_at <= ? OR (refused_at IS NULL AND created_at <= ?))')
      .bind(id, row.id, refusedSince(now), waitingSince(now)),
    // Both limits, the guild's own word and that the character is in no guild are
    // held by the write itself.
    db
      .prepare(
        `INSERT OR IGNORE INTO guild_applications (guild_id, character_id, created_at)
         SELECT g.id, ?, ? FROM guilds g WHERE g.id = ? AND g.applications = 1 AND g.applications_from <= ?
           AND NOT EXISTS (SELECT 1 FROM guild_members WHERE character_id = ?)
           AND (SELECT COUNT(*) FROM guild_applications a WHERE a.character_id = ? AND ${WAITING}) < ?
           AND (SELECT COUNT(*) FROM guild_applications a WHERE a.guild_id = g.id AND ${WAITING}) < ?`,
      )
      .bind(row.id, now, id, row.level, row.id, row.id, waitingSince(now), rules().atOnce, waitingSince(now), rules().waitingMost),
    ...(word
      ? [
          db
            .prepare(`INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${made}`)
            .bind(channel, session.userId, row.id, row.name, row.level, row.class_id, word, now, id, row.id, now),
          db
            .prepare(`UPDATE guild_applications SET message_id = (SELECT MAX(id) FROM chat_messages WHERE channel = ? AND character_id = ? AND created_at = ?) WHERE guild_id = ? AND character_id = ? AND created_at = ? AND message_id IS NULL`)
            .bind(channel, row.id, now, id, row.id, now),
        ]
      : []),
    wordsSwept(db, row.id),
  ]);
  if (written.meta.changes !== 1) {
    // Another tap's got there first, or something changed since it was read.
    if (await guildOf(db, row.id)) throw new ApiError(409, 'in_guild', 'Najpierw opuść swoją gildię.');
    const after = await read();
    const why = after && refusal(after, cap, (await applicationsView(db, row.id, now)).own, row.level, now);
    if (why && why.state !== 'waiting') throw refusedError(why, after, cap);
    if (!why) throw new ApiError(409, 'guild_changed', 'Gildia zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  }
  return sent();
}

// The player's words as the chat keeps them: none typed is none; a silenced
// account, and one that has not agreed to the chat's rules, adds none.
async function wordOf({ env, now }, userId, character, channel, value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const db = env.DB;
  const account = await accountOf(db, userId);
  if (wordState(account, now) === 'muted') throw new ApiError(403, 'muted', mutedText(account.chat_muted_until));
  if (wordState(account, now) === 'rules') throw new ApiError(403, 'rules', 'Najpierw zaakceptuj zasady czatu.');
  const { wordLength } = rules();
  if ([...value.replace(/\s+/g, ' ').trim()].length > wordLength) throw new ApiError(400, 'too_long', `Możesz dopisać najwyżej ${wordLength} znaków.`);
  return playersText({ db, now, userId, character, role: chatRole(env, account) }, channel, value);
}

// POST /api/guild/withdraw { guildId }: the character takes its application back.
export async function withdrawApplication(context) {
  const { player, db } = await requireApplicant(context);
  const body = await readJson(context.request);
  const { row } = player;
  await db.batch([
    db.prepare('DELETE FROM guild_applications WHERE guild_id = ? AND character_id = ? AND refused_at IS NULL AND accepted_at IS NULL').bind(guildIdOf(body.guildId), row.id),
    wordsSwept(db, row.id),
  ]);
  return guildAnswer(db, row.id, context.now, { text: t('Zgłoszenie wycofane.') });
}

// --- Those who take people in ------------------------------------------------

// The applications waiting for the guild, the longest first, for those who accept
// them (`viewer`, the row of the one who looks): each character as the page's rows and busts show it, its
// form and class level, when it was last online and when it applied, and its
// words, but those taken down or by a player this one hides. With the tryb
// uproszczony of the one who looks on, its Moc.
export async function waitingView(db, viewer, guild, now) {
  const asked = db
    .prepare(
      `SELECT a.character_id, a.created_at AS applied_at, u.seen_at AS account_seen, m.id AS word_id, m.text AS word
       FROM guild_applications a JOIN characters c ON c.id = a.character_id JOIN users u ON u.id = c.user_id
       LEFT JOIN chat_messages m ON m.id = a.message_id AND m.hidden_at IS NULL AND m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ?)
       WHERE a.guild_id = ? AND ${WAITING} AND NOT EXISTS (SELECT 1 FROM guild_members x WHERE x.character_id = a.character_id)
       ORDER BY a.created_at, a.character_id LIMIT ?`,
    )
    .bind(viewer.user_id, guild.id, waitingSince(now), rules().waitingMost)
    .all();
  const [{ results: applied }, settings] = await Promise.all([
    asked,
    db.prepare('SELECT applications, applications_from FROM guilds WHERE id = ?').bind(guild.id).first(),
  ]);
  // The characters on their own: a row of theirs with anything more has too many
  // columns for D1, which gives a hundred at most.
  const { results: characters } = applied.length === 0 ? { results: [] } : await db.prepare('SELECT * FROM characters WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(applied.map((one) => one.character_id))).all();
  const byId = new Map(characters.map((row) => [row.id, row]));
  const results = applied.filter((one) => byId.has(one.character_id)).map((one) => ({ ...byId.get(one.character_id), ...one }));
  const { onlineSeconds } = content().community.trade;
  const powers = simpleOn(viewer) ? await powersOf(db, results) : null;
  return {
    open: settings?.applications === 1,
    from: settings?.applications_from ?? 1,
    levelMost: rules().levelMost,
    waiting: results.map((row) => {
      const character = engineCharacter(row);
      return {
        id: row.id,
        name: row.name,
        nameColor: nameColorOf(row.cosmetics),
        classId: row.class_id,
        className: classNameOf(character, content()),
        level: row.level,
        classLevel: row.class_level,
        appearance: row.appearance,
        skin: character.skin,
        evolution: row.evolution ?? null,
        outfit: character.outfit ?? null,
        form: character.form ?? null,
        online: row.role === 'player' && (row.account_seen ?? 0) >= now - onlineSeconds * 1000,
        lastSeen: row.account_seen ?? null,
        at: row.applied_at,
        // The player's own character: someone else accepts it.
        own: row.user_id === viewer.user_id,
        ...(row.word_id && { word: row.word, messageId: row.word_id }),
        ...(powers && { power: powers.get(row.id) }),
      };
    }),
  };
}

// The Moc of each of `rows`, characters, in what it wears, by its id.
export async function powersOf(db, rows) {
  const { results } = await db.prepare('SELECT character_id, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(rows.map((row) => row.id))).all();
  return new Map(
    rows.map((row) => {
      const worn = results.filter((item) => item.character_id === row.id).map((item) => ({ ...JSON.parse(item.data), equippedSlot: item.slot }));
      return [row.id, powerJudge(engineCharacter(row), worn, content()).now];
    }),
  );
}

// How many wait for the leader and the deputies, or whoever else decides, for the Sala
// Narad's first page (guild-hall.js), and whether any does, for the guild's dots
// (guild-todo.js): none for a member who does not.
export async function applicationsWaiting(db, guild, now) {
  if (!mayIn(guild, 'recruit', now)) return 0;
  const { count } = await db
    .prepare(`SELECT COUNT(*) AS count FROM guild_applications a WHERE a.guild_id = ? AND ${WAITING} AND NOT EXISTS (SELECT 1 FROM guild_members x WHERE x.character_id = a.character_id)`)
    .bind(guild.id, waitingSince(now))
    .first();
  return count;
}
export const applicationsTodo = async (db, guild, now) => (await applicationsWaiting(db, guild, now)) > 0;

const settled = () => new ApiError(409, 'application_gone', 'To zgłoszenie już rozpatrzono albo gracz je wycofał.');

// The one who decides, the guild, and the character a request names while its
// application waits there.
async function decision(context) {
  const { session, player, db } = await requireApplicant(context);
  const body = await readJson(context.request);
  const guild = await guildWithRight(db, player.row.id, 'recruit', context.now);
  if (!Number.isInteger(body.characterId)) throw new ApiError(400, 'invalid_character', 'Nie ma takiej postaci.');
  const applicant = await waitingApplicant(db, guild.id, body.characterId, context.now);
  if (!applicant) throw settled();
  return { session, player, db, guild, applicant };
}
const waitingApplicant = (db, guildId, characterId, now) =>
  db.prepare(`SELECT c.* FROM guild_applications a JOIN characters c ON c.id = a.character_id WHERE a.guild_id = ? AND a.character_id = ? AND ${WAITING}`).bind(guildId, characterId, waitingSince(now)).first();

// Heading a decision: the one who decides still may, and the application still
// waits, so of two at once one goes through.
function stillWaits(db, guildId, deciderId, characterId, now) {
  const may = mayNow('recruit', deciderId, guildId, now);
  return assertion(db, `${may.sql} AND EXISTS (SELECT 1 FROM guild_applications a WHERE a.guild_id = ? AND a.character_id = ? AND ${WAITING})`, [...may.binds, guildId, characterId, waitingSince(now)]);
}

// A character whose application waits comes into the guild: by "Przyjmij", or by
// an invitation to it (inviteToGuild).
export async function acceptApplicant(db, player, guild, applicant, now) {
  if (applicant.user_id === player.row.user_id) throw new ApiError(403, 'own', 'Zgłoszenie własnej postaci musi przyjąć ktoś inny.');
  await joinGuild(db, guild.id, applicant, now, { guard: stillWaits(db, guild.id, player.row.id, applicant.id, now), raced: settled, taken: () => new ApiError(409, 'in_guild', `${applicant.name} jest już w gildii.`) });
  return guildAnswer(db, player.row.id, now, { text: t('{name} jest w gildii.', { name: applicant.name }) });
}
export const applicantOf = (db, guildId, characterId, now) => waitingApplicant(db, guildId, characterId, now);

// POST /api/guild/applications/accept { characterId }
export async function acceptApplication(context) {
  const { player, db, guild, applicant } = await decision(context);
  return acceptApplicant(db, player, guild, applicant, context.now);
}

// POST /api/guild/applications/refuse { characterId }
export async function refuseApplication(context) {
  const { player, db, guild, applicant } = await decision(context);
  const { now } = context;
  await atomically(
    db,
    [
      stillWaits(db, guild.id, player.row.id, applicant.id, now),
      db.prepare('UPDATE guild_applications SET refused_at = ?, message_id = NULL WHERE guild_id = ? AND character_id = ?').bind(now, guild.id, applicant.id),
      wordsSwept(db, applicant.id),
    ],
    settled,
  );
  return guildAnswer(db, player.row.id, now, { text: t('Zgłoszenie odrzucone: {name}.', { name: applicant.name }) });
}

// POST /api/guild/applications/settings { open, from }: whether the guild takes
// applications and from which level; those waiting stay.
export async function setApplications(context) {
  const { player, db } = await requireApplicant(context);
  const body = await readJson(context.request);
  const guild = await guildWithRight(db, player.row.id, 'recruit', context.now);
  const { levelMost } = rules();
  if (typeof body.open !== 'boolean') throw new ApiError(400, 'invalid_open', 'Wybierz, czy gildia przyjmuje zgłoszenia.');
  if (!Number.isInteger(body.from) || body.from < 1 || body.from > levelMost) throw new ApiError(400, 'invalid_level', `Najniższy poziom to liczba od 1 do ${levelMost}.`);
  await atomically(
    db,
    [
      stillMay(db, 'recruit', player.row.id, guild.id, context.now),
      db.prepare('UPDATE guilds SET applications = ?, applications_from = ? WHERE id = ?').bind(body.open ? 1 : 0, body.from, guild.id),
    ],
    () => new ApiError(409, 'guild_changed', 'Gildia zmieniła się w międzyczasie. Spróbuj jeszcze raz.'),
  );
  return guildAnswer(db, player.row.id, context.now, { text: t('Zapisane.') });
}

// --- The phones --------------------------------------------------------------

// The phone notifications of the applications (push.js), as rallyNotices gives
// them: to a guild's leader and deputies, or whoever else accepts them, while
// applications they were not told of wait, at most once in `pushEveryMinutes` for a guild, and to a player whose
// application was accepted after `from` up to `to`. Only to a played character
// whose player has a phone signed up; none of an application of one's own
// account, nor by a player one hides.
export async function applicationNotices(db, from, to) {
  const told = to - rules().pushEveryMinutes * 60000;
  const phone = `c.role = 'player' AND c.user_id IN (${PHONES})`;
  const accepts = maySql('recruit', to);
  const [waiting, accepted] = await db.batch([
    db
      .prepare(
        `SELECT g.id AS guild_id, g.name AS guild_name, c.user_id, (SELECT u.language FROM users u WHERE u.id = c.user_id) AS language, COUNT(*) AS count, MIN(p.name) AS name
         FROM guild_applications a JOIN guilds g ON g.id = a.guild_id JOIN characters p ON p.id = a.character_id
         JOIN guild_members m ON m.guild_id = g.id AND ${accepts.sql} JOIN characters c ON c.id = m.character_id
         WHERE ${WAITING} AND a.created_at <= ? AND a.created_at > COALESCE(g.applications_told_at, 0) AND COALESCE(g.applications_told_at, 0) <= ? AND ${phone}
           AND p.user_id != c.user_id AND p.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = c.user_id)
         GROUP BY g.id, c.user_id`,
      )
      .bind(...accepts.binds, waitingSince(to), to, told),
    db
      .prepare(
        `SELECT g.id AS guild_id, g.name AS guild_name, a.accepted_at, c.user_id, (SELECT u.language FROM users u WHERE u.id = c.user_id) AS language
         FROM guild_applications a JOIN guilds g ON g.id = a.guild_id JOIN characters c ON c.id = a.character_id
         WHERE a.accepted_at > ? AND a.accepted_at <= ? AND ${phone}`,
      )
      .bind(from, to),
  ]);
  const guilds = [...new Set(waiting.results.map((row) => row.guild_id))];
  if (guilds.length > 0) await db.prepare('UPDATE guilds SET applications_told_at = ? WHERE id IN (SELECT value FROM json_each(?))').bind(to, JSON.stringify(guilds)).run();
  const due = new Map();
  const add = (row, notice) => due.set(row.user_id, [...(due.get(row.user_id) ?? []), runInLanguage(accountLanguage(row.language), notice)]);
  for (const row of waiting.results) {
    add(row, () => ({
      tag: `apply-${row.guild_id}`,
      url: '#/gildia/members',
      at: to,
      title: t('Zgłoszenia do gildii {guild}', { guild: row.guild_name }),
      body: row.count === 1 ? t('{name} chce dołączyć do Twojej gildii.', { name: row.name }) : t('Nowe zgłoszenia do Twojej gildii: {count}.', { count: row.count }),
    }));
  }
  for (const row of accepted.results) {
    add(row, () => ({ tag: `accepted-${row.guild_id}`, url: '#/gildia', at: row.accepted_at, title: t('Jesteś w gildii {guild}', { guild: row.guild_name }), body: t('Gildia przyjęła Twoje zgłoszenie. Zajrzyj do niej i przywitaj się na czacie.') }));
  }
  return due;
}
