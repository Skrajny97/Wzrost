// Login sessions kept in D1 and referenced by an HttpOnly cookie.
// The cookie holds a random token; the database stores only its SHA-256 hash.

import { ApiError } from './http.js';
import { sha256Hex, toBase64Url } from './encoding.js';
import { englishOn } from './features.js';
import { accountLanguage } from './i18n.js';
import { accountNameView } from './names.js';
import { adultAnswer, iosApp, noteAdult } from './platform.js';
import { renameFirst, waitingNamesSql } from './refused-names.js';
import { pointsFirst, waitingPointsSql } from './stat-points.js';

export const SESSION_COOKIE = '__Host-sid';
const DAY_MS = 24 * 60 * 60 * 1000;
export const SESSION_TTL_MS = 30 * DAY_MS;
// A session used when less than this remains is extended to the full TTL.
const REFRESH_BELOW_MS = 15 * DAY_MS;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

// A new session of the account. With `passwordHash`, only while the
// account's password is still that one (accounts.js login): null when a
// new password came in the meantime, whose change ended every session.
export async function createSession(db, userId, now, passwordHash = null) {
  const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const expiresAt = now + SESSION_TTL_MS;
  const id = await sha256Hex(token);
  const made = await (passwordHash === null
    ? db.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(id, userId, now, expiresAt)
    : db
        .prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)')
        .bind(id, userId, now, expiresAt, userId, passwordHash)
  ).run();
  if (made.meta.changes !== 1) return null;
  return { token, expiresAt };
}

// Returns the session id (token hash) named by the request cookie, or null.
export async function sessionIdFromRequest(request) {
  const token = sessionToken(request);
  return token ? sha256Hex(token) : null;
}

// The session the request's cookie names, or null: its id and the token.
async function namedSession(request) {
  const token = sessionToken(request);
  return token ? { id: await sha256Hex(token), token } : null;
}

const sessionStatement = (db, id) =>
  db
    .prepare(
      `SELECT s.expires_at, u.id AS user_id, u.login, u.email, u.created_at, u.google_sub, u.apple_sub, u.email_confirmed_at, u.email_required, u.news_seen,
         u.skip_tutorials, u.language, u.age_confirmed_at, u.age_required, u.adult_confirmed_at, u.adult_answered_at, u.password_hash != 'google' AS has_password,
         u.account_name, u.account_name_at, u.account_name_hint, u.rating_asked_at, ${waitingNamesSql('u.id')} AS renames, ${waitingPointsSql('u.id')} AS points_wait
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`,
    )
    .bind(id);

export async function getSession(db, request, now) {
  const named = await namedSession(request);
  return named && sessionOf(db, named, await sessionStatement(db, named.id).first(), now);
}

// The session as read (`row`, sessionStatement), or null for none or one
// that has ended.
async function sessionOf(db, { id, token }, row, now) {
  if (!row) return null;
  if (row.expires_at <= now) {
    await deleteSession(db, id);
    return null;
  }
  noteAdult(adultAnswer(row));
  return {
    id,
    token,
    expiresAt: row.expires_at,
    userId: row.user_id,
    user: userView(row),
    // The newest "Co nowego?" entry the account has seen (news.js).
    newsSeen: row.news_seen ?? 0,
    // The names its player has to change before anything else
    // (refused-names.js): [{ kind, name }].
    renames: JSON.parse(row.renames ?? '[]'),
    // Its character, while its points wait to be given anew (stat-points.js).
    pointsWait: row.points_wait ?? null,
  };
}

// The account as the page sees it. An account bound to Google counts as
// confirmed: Google confirmed its owner (email.js). `skipTutorials`:
// "Pomijaj objaśnienia narratora" in the settings, for all the account's
// characters (tutorial.js). `language`: the account's, "pl" or "en"
// (i18n.js), only where English is on: the live game's account has none.
// The account's name for the chat (832 A, names.js accountNameView):
// `accountName`, `accountNameFrom` and `accountNameHint`.
export function userView(row) {
  const google = row.google_sub !== null;
  return {
    login: row.login,
    email: row.email,
    createdAt: row.created_at,
    google,
    emailConfirmed: google || row.email_confirmed_at !== null,
    emailRequired: row.email_required === 1,
    skipTutorials: row.skip_tutorials === 1,
    // A new account made with Google answers once that its player is 16 or
    // over before it plays (725 A, accounts.js confirmAge).
    ageRequired: row.age_required === 1 && (row.age_confirmed_at ?? null) === null,
    // In the iPhone app, the answer to „Masz skończone 18 lat?” (parlour.js).
    // And whether Apple signs it in (apple.js).
    ...(iosApp() && { parlour: adultAnswer(row), apple: (row.apple_sub ?? null) !== null }),
    // A password to change in the Ustawienia (838 A, password.js): an
    // account made with Google has none (NO_PASSWORD in google.js).
    password: row.has_password === 1,
    ...accountNameView(row),
    // Whether the game still asks once for a rating in the Sklep Play
    // (#396, src/client/rating.js): only where the row says it was not
    // asked, so a row read without it never asks again.
    ratingAsk: row.rating_asked_at === null,
    ...(englishOn() && { language: accountLanguage(row.language) }),
  };
}

export async function requireSession({ request, env, now }) {
  return signedIn(await getSession(env.DB, request, now));
}

function signedIn(session) {
  if (!session) throw new ApiError(401, 'unauthorized', 'Nie jesteś zalogowany.');
  return session;
}

// The game itself waits for a confirmed e-mail on an account that needs one
// (email.js), and for a new name in place of one the game does not allow
// (refused-names.js), and for the points to be given anew (stat-points.js).
// The account, signing out and sending the link do not.
export async function requirePlayable(context) {
  return playable(context, await requireSession(context));
}

// The character the session's account plays and the account itself, in SQL
// from the session's id bound as ?1: for what is read along with it
// (requirePlayableWith).
export const OF_SESSION = {
  id: "(SELECT c.id FROM sessions s JOIN characters c ON c.user_id = s.user_id AND c.role = 'player' WHERE s.id = ?1)",
  account: '(SELECT user_id FROM sessions WHERE id = ?1)',
};

// requirePlayable, with what the request needs of the account besides, read
// in the same go with the database: `beside(id)` gives the statements by the
// session's id, and `read` holds their results. Each question of its own
// takes some 15 ms, and every request of a player asks for its character
// (24.12.2026: „serio się gra zacina”).
export async function requirePlayableWith(context, beside) {
  const { request, env, now } = context;
  const named = await namedSession(request);
  if (!named) return signedIn(null);
  const [found, ...read] = await env.DB.batch([sessionStatement(env.DB, named.id), ...beside(named.id)]);
  return { session: playable(context, signedIn(await sessionOf(env.DB, named, found.results[0], now))), read };
}

// Whether the account itself still waits for something before it plays
// anywhere: its e-mail, or its player's age (playable; door.js).
export const accountWaits = (user) => (user.emailRequired && !user.emailConfirmed) || user.ageRequired;

function playable(context, session) {
  if (session.user.emailRequired && !session.user.emailConfirmed) {
    throw new ApiError(403, 'email_unconfirmed', 'Najpierw potwierdź adres e-mail: link czeka w skrzynce.');
  }
  if (session.user.ageRequired) throw new ApiError(403, 'age_unconfirmed', iosApp() ? 'Najpierw potwierdź, że masz co najmniej 18 lat.' : 'Najpierw potwierdź, że masz co najmniej 16 lat.');
  // Of a player of another server, what waits for his character there
  // (insight-guests.js).
  const { renames, pointsWait } = context.guest ?? session;
  renameFirst(context, renames);
  pointsFirst(context, pointsWait);
  return session;
}

// Extends a session that is past half of its lifetime. Returns the new expiry or null.
export async function refreshSession(db, session, now) {
  if (session.expiresAt - now >= REFRESH_BELOW_MS) return null;
  const expiresAt = now + SESSION_TTL_MS;
  await db.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?').bind(expiresAt, session.id).run();
  return expiresAt;
}

export async function deleteSession(db, id) {
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
}

export function sessionCookie(token, expiresAt, now) {
  const maxAge = Math.floor((expiresAt - now) / 1000);
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearedSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function sessionToken(request) {
  const token = readCookie(request, SESSION_COOKIE);
  return token && TOKEN_PATTERN.test(token) ? token : null;
}

export function readCookie(request, name) {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator !== -1 && part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}
