// The automat that keeps the chat's rules (DECISIONS.md, „Czat: automat, który
// pilnuje zasad”; the author, 28.12.2026). Every word a player writes for the others
// comes in by one door, playersText: in each channel of the chat and in a private
// conversation, on a guild's Forum, in the talks with the author, under "Co nowego?",
// in a description, a guest book or an application to a guild. What the lists refuse
// there (src/engine/chat-guard.js; data/chat.json, `guard`) is written nowhere but
// here, for the moderation.
//
// The writer hears why, and what comes next: the third such attempt within an hour
// silences the account for an hour, and the next one within a day of that for a day.
// The same words again are no new attempt, as a second tap must silence nobody. For
// good only a person silences (chat.js, moderateChat).
//
// The author's own words are never refused. A moderator's are, but the automat
// neither counts them nor silences a moderator.
//
// Its silences wait in the moderation's window beside the reported messages, and
// there a moderator takes one back, makes it last for good or lets it be. One set by
// a person only the author takes back, as before.

import { FOREVER, RefusedText, chatRole, cleanText, mutedText, requireModeration, untilWords } from './chat.js';
import { content } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { iosApp } from './platform.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;

// The words of a player for others, as the chat keeps them (cleanText in chat.js,
// with its `options`), or the error that says what is wrong with them. `who` writes:
// { db, now, userId, character, role }, the role as the chat's (chatRole); `channel`:
// where to, as chat_messages names it.
export async function playersText(who, channel, raw, options = {}) {
  try {
    return cleanText(raw, { ...options, author: who.role === 'admin' });
  } catch (error) {
    throw error instanceof RefusedText ? await attempted(who, channel, error) : error;
  }
}

// Of an account (?1) the rows that count, and whether one of them is an attempt since
// ?2 or a silence that ended after ?3 or still lasts.
const COUNTED = 'FROM chat_refusals r WHERE r.user_id = ?1 AND r.lifted_at IS NULL';
const ATTEMPTS = `(SELECT COUNT(*) ${COUNTED} AND r.created_at > ?2)`;
const SILENCES = `(SELECT COUNT(*) ${COUNTED} AND r.silenced_until > ?3)`;

// Text the lists refused, written down with the silence it brings, and the answer to
// its writer. All of it is one batch, which the database does alone: of attempts
// that come at the same moment each counts once, and none after the silence.
async function attempted({ db, now, userId, character, role }, channel, { kind, text }) {
  const words = content().chat.texts.guard;
  if (role) return new ApiError(400, 'refused', words[kind]);
  const { attempts, withinMinutes, silenceMinutes, againHours, longSilenceHours } = content().chat.guard;
  const since = [now - withinMinutes * MINUTE, now - againHours * HOUR];
  const [made, , , state] = await db.batch([
    db
      .prepare(
        `INSERT INTO chat_refusals (user_id, character_id, name, channel, kind, text, created_at)
         SELECT id, ?3, ?4, ?5, ?6, ?7, ?8 FROM users
         WHERE id = ?1 AND COALESCE(chat_muted_until, 0) <= ?8 AND NOT EXISTS (SELECT 1 ${COUNTED} AND r.created_at > ?2 AND r.text = ?7)`,
      )
      .bind(userId, since[0], character.id, character.name, channel, kind, text, now),
    db
      .prepare(
        `UPDATE chat_refusals SET silenced_until = CASE WHEN ${SILENCES} > 0 THEN ?4 WHEN ${ATTEMPTS} >= ?5 THEN ?6 END
         WHERE changes() = 1 AND id = last_insert_rowid()`,
      )
      .bind(userId, ...since, now + longSilenceHours * HOUR, attempts, now + silenceMinutes * MINUTE),
    db.prepare(
      `UPDATE users SET chat_muted_until = (SELECT silenced_until FROM chat_refusals WHERE id = last_insert_rowid())
       WHERE changes() = 1 AND id = ? AND (SELECT silenced_until FROM chat_refusals WHERE id = last_insert_rowid()) > COALESCE(chat_muted_until, 0)`,
    ).bind(userId),
    db.prepare(`SELECT COALESCE(u.chat_muted_until, 0) AS until, ${ATTEMPTS} AS attempts, ${SILENCES} AS silences FROM users u WHERE u.id = ?1`).bind(userId, ...since),
  ]);
  const { until, attempts: count, silences } = state.results[0];
  const said = (next) => `${words[kind]} ${next}`;
  if (until > now) {
    // Silenced by another request at the same moment, or by a moderator.
    if (made.meta.changes !== 1) return new ApiError(403, 'muted', mutedText(until));
    return new ApiError(403, 'silenced', said((silences > 1 ? words.again : words.silenced).replace('{until}', untilWords(until))));
  }
  return new ApiError(400, 'refused', said(count > 1 ? words.second : words.first));
}

// --- For the moderation ---------------------------------------------------------

// SQL: the rows of silences nobody has looked at yet, and how many accounts they are of.
const WAITING = 'silenced_until IS NOT NULL AND looked_at IS NULL';
export const WAITING_SILENCES = `(SELECT COUNT(DISTINCT user_id) FROM chat_refusals WHERE ${WAITING})`;

// Where a refused text was to go, in the reader's language. The iPhone app has no
// talks with the author (insight-pass.js).
const PLACES = {
  private: 'prywatna', news: 'komentarz do zmiany', guild: 'Gildia', notice: 'ogłoszenie gildii', lead: 'Dowództwo', party: 'Przymierze', staff: 'Administracja', veterans: 'Weterani',
  forum: 'Forum gildii', apply: 'zgłoszenie do gildii', 'guild-about': 'opis gildii', about: 'opis postaci', book: 'księga gości', insight: 'Rozmowy z autorem',
};
function placeOf(channel) {
  const own = content().chat.channels.find((one) => one.id === channel);
  const [kind] = channel.split(':');
  if (own) return own.name;
  return kind === 'insight' && iosApp() ? undefined : t(PLACES[kind]);
}

// The accounts the automat silenced and nobody has looked at since, the longest
// waiting first, each once, by its newest silence, with every attempt of the last days
// that counts. The admin also sees the login, as of a reported message (chatReports).
export async function silencesView({ env, now }, role) {
  const [silences, attempts] = await env.DB.batch([
    env.DB.prepare(
      `SELECT r.id, r.user_id, COALESCE(c.name, r.name) AS name, r.silenced_until, u.login, u.google_sub, u.chat_moderator, u.chat_muted_until
       FROM chat_refusals r JOIN users u ON u.id = r.user_id LEFT JOIN characters c ON c.id = r.character_id AND c.user_id = r.user_id
       WHERE r.id IN (SELECT MAX(id) FROM chat_refusals WHERE ${WAITING} GROUP BY user_id)
       ORDER BY r.id LIMIT 100`,
    ),
    env.DB.prepare(`SELECT user_id, channel, kind, text, created_at FROM chat_refusals WHERE lifted_at IS NULL AND user_id IN (SELECT user_id FROM chat_refusals WHERE ${WAITING}) ORDER BY id`),
  ]);
  const { kinds } = content().chat.texts.guard;
  return silences.results.map((row) => ({
    id: row.id,
    name: row.name,
    login: role === 'admin' ? row.login : undefined,
    role: chatRole(env, row),
    // Until when the automat silenced it, and until when it is silenced now, which
    // a person may have made longer or ended (`byHand`).
    until: row.silenced_until,
    mutedUntil: row.chat_muted_until > now ? row.chat_muted_until : null,
    byHand: row.chat_muted_until > now && row.chat_muted_until !== row.silenced_until,
    attempts: attempts.results.filter((one) => one.user_id === row.user_id).map((one) => ({ kind: kinds[one.kind], place: placeOf(one.channel), text: one.text, at: one.created_at })),
  }));
}

const looked = (db, userId, now) => db.prepare(`UPDATE chat_refusals SET looked_at = ? WHERE user_id = ? AND ${WAITING}`).bind(now, userId);
// The attempts of an account until now count for nothing any more.
const lifted = (db, userId, now) => db.prepare('UPDATE chat_refusals SET lifted_at = COALESCE(lifted_at, ?1), looked_at = COALESCE(looked_at, ?1) WHERE user_id = ?2').bind(now, userId);

// POST /api/chat/silence { id, action }: the moderation's decision on a silence of the
// automat, by the number its window has (silencesView). "lift" ends it as a mistake,
// and the attempts are forgotten; "muteForever" makes it last for good, from now on
// one set by a person; "right" only takes it off the list. A moderator ends none that
// a person has set since, which only the author does.
export async function decideSilence(context) {
  const { role, db } = await requireModeration(context);
  const { id, action } = await readJson(context.request);
  const { env, now } = context;
  const row = Number.isInteger(id)
    ? await db
        .prepare(`SELECT r.user_id, u.login, u.google_sub, u.chat_moderator FROM chat_refusals r JOIN users u ON u.id = r.user_id WHERE r.id = ? AND ${WAITING}`)
        .bind(id)
        .first()
    : null;
  if (!row) throw new ApiError(404, 'no_silence', 'Tego wyciszenia nie ma już na liście.');
  if (role === 'moderator' && chatRole(env, row)) throw new ApiError(403, 'protected', 'Wiadomości moderacji nie moderujesz.');
  const userId = row.user_id;
  if (action === 'lift') {
    const own = role === 'admin' ? '' : ` AND (chat_muted_until <= ?2 OR chat_muted_until IN (SELECT silenced_until FROM chat_refusals WHERE user_id = ?1))`;
    const ended = await db.prepare(`UPDATE users SET chat_muted_until = NULL WHERE id = ?1${own}`).bind(userId, ...(own ? [now] : [])).run();
    if (ended.meta.changes !== 1 && (await db.prepare('SELECT chat_muted_until AS until FROM users WHERE id = ?').bind(userId).first('until')) > now) {
      throw new ApiError(409, 'by_hand', 'Tego wyciszenia nie ustawił automat. Zdejmie je tylko autor gry.');
    }
    await lifted(db, userId, now).run();
  } else if (action === 'muteForever') {
    await db.batch([db.prepare('UPDATE users SET chat_muted_until = ? WHERE id = ?').bind(FOREVER, userId), looked(db, userId, now)]);
  } else if (action === 'right') await looked(db, userId, now).run();
  else throw new ApiError(400, 'invalid_action', 'Nieznana decyzja.');
  return json({ ok: true });
}

// The author let the account write again in his panel (chat.js, unmuteInChat): so are
// the automat's silences ended, and its attempts forgotten.
export const forgiven = (db, login, now) =>
  db.prepare('UPDATE chat_refusals SET lifted_at = COALESCE(lifted_at, ?1), looked_at = COALESCE(looked_at, ?1) WHERE user_id = (SELECT id FROM users WHERE login = ?2)').bind(now, login);

// --- What does not stay -----------------------------------------------------------

// With the account (accounts.js).
export const refusalsGone = (db, userId) => db.prepare('DELETE FROM chat_refusals WHERE user_id = ?').bind(userId);

// At the top of every hour (index.js): the texts older than keepDays, as the privacy
// policy says.
export async function sweepRefusals(db, now) {
  if (new Date(now).getUTCMinutes() !== 0) return;
  await db.prepare('DELETE FROM chat_refusals WHERE created_at <= ?').bind(now - content().chat.guard.keepDays * 24 * HOUR).run();
}
