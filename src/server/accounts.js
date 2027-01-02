// Account endpoints: registration, login, logout and the current user.

import { sendLink } from './email.js';
import { registrationOpen } from './features.js';
import { googleConfigured } from './google.js';
import { ApiError, json, readJson } from './http.js';
import { LANGUAGES, language } from './i18n.js';
import { englishOn } from './features.js';
import { cardRemoval } from './cards.js';
import { duelRemoval } from './card-duel.js';
import { characterView, detachedRows, loadPlayer, requirePlayer } from './characters.js';
import { accountDiscord } from './discord.js';
import { marketRemoval } from './market.js';
import { applicationsOf } from './guild-applications.js';
import { talksRemoval } from './insight-topics.js';
import { forumRemoval } from './guild-topics.js';
import { betsLeft } from './guild-bet.js';
import { guildRemoval } from './guilds.js';
import { partyRemoval } from './parties.js';
import { endAppleLink } from './apple.js';
import { deleteEverywhere } from './door.js';
import { serversWith } from './servers.js';
import { detachRenewals } from './insight.js';
import { booksGone } from './house-visits.js';
import { refusalsGone } from './chat-guard.js';
import { hashPassword, needsRehash, verifyPassword } from './passwords.js';
import { iosApp } from './platform.js';
import { testModeFor, tutorialTestsFor } from './test-mode.js';
import { isAuthor, openBugReports } from './author.js';
import { content } from './content.js';
import { refuseHeld } from './held-names.js';
import { ACCOUNT_NAMES, OTHER_CHARACTERS, accountNameView, checkedName, looksLike, looksTaken, nameKey, withPoints } from './names.js';
import { endWait, refuseOrdered } from './refused-names.js';
import { assertion, atomically } from './atomic.js';
import { OWN_CHARACTERS } from './roles.js';
import {
  clearedSessionCookie,
  createSession,
  deleteSession,
  refreshSession,
  requirePlayable,
  requireSession,
  sessionCookie,
  sessionIdFromRequest,
  userView,
} from './sessions.js';
import { clearLoginFailures, clientOf, takeLoginAttempt, takeRegistration } from './throttle.js';
import { referralRemoval, referredStatements, referrerOf } from './referrals.js';

const LOGIN_PATTERN = /^[A-Za-z0-9_.-]{3,24}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

export function validateLogin(value) {
  const login = typeof value === 'string' ? value.trim() : '';
  if (!LOGIN_PATTERN.test(login)) {
    throw new ApiError(
      400,
      'invalid_login',
      'Login musi mieć od 3 do 24 znaków: litery bez polskich znaków, cyfry oraz _ . -',
    );
  }
  return login;
}

// An empty value means "no e-mail": an account made with a password needs
// one (register), an older one may have none.
export function validateEmail(value) {
  if (value === undefined || value === null) return null;
  const email = typeof value === 'string' ? value.trim().toLowerCase() : value;
  if (email === '') return null;
  if (typeof email !== 'string' || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, 'invalid_email', 'Podaj poprawny adres e-mail.');
  }
  return email;
}

export function validatePassword(value) {
  const length = typeof value === 'string' ? [...value].length : 0;
  if (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH) {
    throw new ApiError(400, 'invalid_password', 'Hasło musi mieć od 8 do 128 znaków.');
  }
  return value;
}

function validLanguage(value) {
  if (!LANGUAGES.includes(value)) throw new ApiError(400, 'invalid_language', 'Nie ma takiego języka.');
  return value;
}

const loginTaken = () => new ApiError(409, 'login_taken', 'Ten login jest już zajęty.');
const emailTaken = () =>
  new ApiError(409, 'email_taken', 'Ten e-mail jest już przypisany do innego konta.');

// A new account plays once the link sent to its e-mail is opened
// (email.js); until then the page asks for it.
export async function register({ request, env, now }) {
  if (!registrationOpen()) throw new ApiError(403, 'registration_closed', 'Zakładanie nowych kont jest wyłączone.');
  const body = await readJson(request);
  const login = validateLogin(body.login);
  const email = validateEmail(body.email);
  if (!email) throw new ApiError(400, 'email_required', 'Podaj adres e-mail: wyślemy na niego link, który otworzy konto.');
  const password = validatePassword(body.password);
  // The game is for people aged 16 or over (725 A): the form's "Mam co
  // najmniej 16 lat"; the iPhone app, rated 18+, asks for 18 (3209 A), which
  // answers the Salon's question too (parlour.js).
  const inApp = iosApp();
  if (inApp && body.adult18 !== true) throw new ApiError(400, 'age_required', 'Aplikacja Insight jest dla osób, które mają co najmniej 18 lat. Zaznacz „Mam co najmniej 18 lat”.');
  if (body.adult !== true) throw new ApiError(400, 'age_required', 'Insight jest dla osób, które mają co najmniej 16 lat. Zaznacz „Mam co najmniej 16 lat”.');
  // The language picked in the form ("Język gry"), else the page's; Polish
  // where English is off.
  const chosenLanguage = englishOn() && body.language !== undefined ? validLanguage(body.language) : language();
  const db = env.DB;
  // A limit of accounts from one network a day (throttle.js), counted
  // before anything else is looked up.
  const client = clientOf(request);
  const blockedFor = client === null ? null : await takeRegistration(db, client, now);
  if (blockedFor !== null) {
    const hours = Math.ceil(blockedFor / 3600000);
    throw new ApiError(429, 'too_many_accounts', `Z tej sieci założono dziś już wiele kont. Spróbuj ponownie za ${hours} h.`, {
      'Retry-After': String(Math.ceil(blockedFor / 1000)),
    });
  }

  if (await db.prepare('SELECT 1 FROM users WHERE login = ?').bind(login).first()) throw loginTaken();
  if (email && (await db.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first())) {
    throw emailTaken();
  }

  const passwordHash = await hashPassword(password);
  let userId;
  try {
    const result = await db
      .prepare('INSERT INTO users (login, email, password_hash, created_at, email_required, language, age_confirmed_at, adult_confirmed_at, adult_answered_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)')
      .bind(login, email, passwordHash, now, chosenLanguage, now, inApp ? now : null, inApp ? now : null)
      .run();
    userId = result.meta.last_row_id;
  } catch (error) {
    // Another registration with the same login or e-mail won the race.
    const message = String(error?.message);
    if (message.includes('users.email')) throw emailTaken();
    if (message.includes('users.login')) throw loginTaken();
    throw error;
  }

  // Made from a player's link (Poleć grę, referrals.js): tied to that
  // account, with the start Punkty Systemu waiting for its first character.
  const referred = referredStatements(db, userId, await referrerOf(db, body.ref));
  if (referred.length > 0) await db.batch(referred);
  const session = await createSession(db, userId, now);
  // The account is made even when the mail fails: the page offers to send it again.
  let emailSent = true;
  try {
    // In the account's language, whatever the page shows.
    await sendLink(env, { userId, login, email, language: chosenLanguage }, new URL(request.url).origin, now);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    emailSent = false;
  }
  const user = userView({ login, email, created_at: now, google_sub: null, email_confirmed_at: null, email_required: 1, skip_tutorials: 0, language: chosenLanguage, has_password: 1, rating_asked_at: null, adult_confirmed_at: inApp ? now : null });
  return json({ user: { ...user, testMode: testModeFor(env, login), tutorialTests: tutorialTestsFor(env, login), author: false, discord: null, discordRewarded: false }, emailSent }, 201, {
    'Set-Cookie': sessionCookie(session.token, session.expiresAt, now),
  });
}

export async function login({ request, env, now }) {
  const body = await readJson(request);
  const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!identifier || !password) {
    throw new ApiError(400, 'missing_credentials', 'Podaj login lub e-mail oraz hasło.');
  }
  const invalidCredentials = new ApiError(
    401,
    'invalid_credentials',
    'Nieprawidłowy login, e-mail lub hasło.',
  );
  if (identifier.length > MAX_EMAIL_LENGTH || [...password].length > MAX_PASSWORD_LENGTH) {
    throw invalidCredentials;
  }

  const db = env.DB;
  const throttleKey = identifier.toLowerCase();
  const blockedFor = await takeLoginAttempt(db, throttleKey, now);
  if (blockedFor !== null) {
    throw new ApiError(
      429,
      'too_many_attempts',
      `Zbyt wiele nieudanych prób logowania. Spróbuj ponownie za ${Math.ceil(blockedFor / 60_000)} min.`,
      { 'Retry-After': String(Math.ceil(blockedFor / 1000)) },
    );
  }

  const columns =
    "id, login, email, password_hash, password_hash != 'google' AS has_password, google_sub, apple_sub, created_at, email_confirmed_at, email_required, skip_tutorials, language, age_confirmed_at, age_required, adult_confirmed_at, adult_answered_at, account_name, account_name_at, account_name_hint, rating_asked_at";
  const query = identifier.includes('@') ? `SELECT ${columns} FROM users WHERE email = ?` : `SELECT ${columns} FROM users WHERE login = ?`;
  const user = await db.prepare(query).bind(identifier).first();
  // The attempt is counted already (takeLoginAttempt); a wrong password
  // leaves it so.
  if (!user || !(await verifyPassword(password, user.password_hash))) throw invalidCredentials;

  await clearLoginFailures(db, throttleKey);
  // An account with test mode, and the author's account, once linked to
  // Google, open only with Google while Google sign-in works, so its test
  // tools and the Author Panel stay with its owner, also with test mode off.
  const google = user.google_sub !== null;
  if (google && googleConfigured(env) && (testModeFor(env, user.login) || isAuthor(env, { login: user.login, google }))) {
    throw new ApiError(403, 'google_only', 'To konto otwiera się tylko przez Google. Stuknij „Zaloguj się przez Google”.');
  }
  // Both only over the password checked (the security review of
  // 12.11.2026): a new password set at the same moment ("Zmień hasło",
  // "Nie pamiętam hasła") ends every session of the account, and the old
  // one may neither come back by an upgrade of its hash nor open a session
  // after that.
  let checkedHash = user.password_hash;
  if (needsRehash(checkedHash)) {
    const upgraded = await hashPassword(password);
    const saved = await db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?').bind(upgraded, user.id, checkedHash).run();
    if (saved.meta.changes === 1) checkedHash = upgraded;
  }
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();

  const session = await createSession(db, user.id, now, checkedHash);
  if (!session) throw invalidCredentials;
  return json(
    {
      user: {
        ...userView(user),
        testMode: testModeFor(env, user.login),
        tutorialTests: tutorialTestsFor(env, user.login),
        author: isAuthor(env, { login: user.login, google: user.google_sub !== null }),
        // Its Discord account and its Punkty Systemu for linking one (discord.js).
        ...(await accountDiscord(db, user.id, now)),
        ...(await serversWith(env, { login: user.login, google: user.google_sub !== null }, user.id)),
      },
    },
    200,
    { 'Set-Cookie': sessionCookie(session.token, session.expiresAt, now) },
  );
}

export async function logout({ request, env }) {
  const sessionId = await sessionIdFromRequest(request);
  if (sessionId) await deleteSession(env.DB, sessionId);
  return json({ ok: true }, 200, { 'Set-Cookie': clearedSessionCookie() });
}

// "Usuń konto" in the settings: the account goes for good, with its
// character and everything the character has, its sessions and its link to
// Google. Typing the login again confirms it. Google Play asks apps where
// one makes an account for this path inside the app.
export async function deleteAccount(context) {
  const session = await requireSession(context);
  const body = await readJson(context.request);
  const typed = typeof body.login === 'string' ? body.login.trim().toLowerCase() : '';
  if (typed !== session.user.login.toLowerCase()) {
    throw new ApiError(400, 'login_mismatch', 'Wpisz swój login, żeby potwierdzić usunięcie konta.');
  }
  // On the game's other servers too, where it has been.
  await deleteEverywhere(context.env, session.userId, () => removeAccount(context.env.DB, session, context.now));
  return json({ ok: true }, 200, { 'Set-Cookie': clearedSessionCookie() });
}

// POST /api/me/age { adult }: a new account made by signing in with Google
// answers once whether its player is 16 or over (725 A). "Mam co najmniej
// 16 lat" lets it play; "Nie mam 16 lat" deletes it at once, as "Usuń
// konto" does. In the iPhone app both are of 18 (`adult18`, 3209 A).
export async function confirmAge(context) {
  const session = await requireSession(context);
  const body = await readJson(context.request);
  const inApp = iosApp();
  if (typeof body.adult !== 'boolean' || (inApp && body.adult && body.adult18 !== true)) throw new ApiError(400, 'invalid_answer', 'Wybierz jedną z odpowiedzi.');
  // "Nie" removes the account only while the question waits: an account
  // that answered goes only with "Usuń konto" and its typed login (review
  // of 12.11.2026).
  if (!body.adult && !session.user.ageRequired) throw new ApiError(409, 'age_answered', 'Wiek jest już potwierdzony. Konto usuniesz w Ustawieniach.');
  if (!body.adult) {
    await removeAccount(context.env.DB, session, context.now);
    return json({ deleted: true }, 200, { 'Set-Cookie': clearedSessionCookie() });
  }
  await context.env.DB.prepare('UPDATE users SET age_confirmed_at = COALESCE(age_confirmed_at, ?), age_required = 0 WHERE id = ?').bind(context.now, session.userId).run();
  if (inApp) await context.env.DB.prepare('UPDATE users SET adult_confirmed_at = ?, adult_answered_at = ? WHERE id = ?').bind(context.now, context.now, session.userId).run();
  return json({ user: { ...session.user, ageRequired: false, ...(inApp && { parlour: 'yes' }) } });
}

// The account goes for good, with its characters and everything they have,
// its sessions and its link to Google; also its copy on another server
// (behind-door.js).
export async function removeAccount(db, session, now) {
  const { login, email } = session.user;
  const id = session.userId;
  const characters = 'SELECT id FROM characters WHERE user_id = ?';
  await db.batch([
    // The topics of the talks with the author it wrote in, before its posts go
    // with its messages; its marks there go with the account, and its votes
    // are taken off the counts.
    ...talksRemoval(db, 'user_id', id),
    // The topics of the guilds' Forums the same (guild-topics.js).
    ...forumRemoval(db, 'user_id', id),
    db.prepare('DELETE FROM insight_guests WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM insight_ballots WHERE user_id = ?').bind(id),
    db
      .prepare(`DELETE FROM chat_reports WHERE user_id = ? OR message_id IN (SELECT id FROM chat_messages WHERE user_id = ? OR recipient_id IN (${characters}))`)
      .bind(id, id, id),
    db
      .prepare(`DELETE FROM chat_mentions WHERE character_id IN (${characters}) OR message_id IN (SELECT id FROM chat_messages WHERE user_id = ? OR recipient_id IN (${characters}))`)
      .bind(id, id, id),
    db.prepare(`DELETE FROM chat_messages WHERE user_id = ? OR recipient_id IN (${characters})`).bind(id, id),
    // The guest books of its characters' houses (house-visits.js).
    booksGone(db, `IN (${characters})`, id),
    db.prepare('DELETE FROM chat_blocks WHERE user_id = ? OR blocked_id = ?').bind(id, id),
    refusalsGone(db, id),
    db.prepare('DELETE FROM news_votes WHERE user_id = ?').bind(id),
    db.prepare(`DELETE FROM chat_closed WHERE character_id IN (${characters}) OR other_id IN (${characters})`).bind(id, id),
    db.prepare('DELETE FROM trade_blocks WHERE user_id = ? OR blocked_id = ?').bind(id, id),
    db.prepare(`DELETE FROM trades WHERE from_id IN (${characters}) OR to_id IN (${characters})`).bind(id, id),
    db.prepare(`DELETE FROM friends WHERE character_id IN (${characters}) OR friend_id IN (${characters})`).bind(id, id),
    db.prepare(`DELETE FROM gifts WHERE sender_id IN (${characters}) OR receiver_id IN (${characters})`).bind(id, id),
    ...['reports', 'activities', 'avatar_activities', 'avatar2_activities', 'work_orders', 'work_places', 'items', 'storage_items', 'core_artifacts', 'buildings', 'bag_space', 'queue_space', 'lottery_tickets', 'newyear_fireworks', 'brotherhood_places', 'standing_gifts'].map((table) =>
      db.prepare(`DELETE FROM ${table} WHERE character_id IN (${characters})`).bind(id),
    ),
    // Its characters' live card matches, ended as lost (card-duel.js).
    ...duelRemoval(db, `IN (${characters})`, [id]),
    // The Talia Systemu's cards, decks and matches (cards.js).
    ...cardRemoval(db, `IN (${characters})`, [id]),
    ...marketRemoval(db, characters, [id]),
    ...partyRemoval(db, characters, [id]),
    betsLeft(db, characters, [id]),
    ...guildRemoval(db, characters, [id], now),
    applicationsOf(db, characters, [id]),
    // Its purchases of Punkty Systemu stay for the bookkeeping, detached
    // (the ids made negative), as its ids may be given again (payments.js).
    db
      .prepare('UPDATE purchases SET user_id = -user_id, character_id = CASE WHEN character_id > 0 THEN -character_id ELSE character_id END WHERE user_id = ?')
      .bind(id),
    // Its „Autorski Wgląd” renews no more: the cron ends it at the gateway
    // (insight-pass.js), and what it gave goes with the account.
    detachRenewals(db, id, now),
    // The Loteria's draws and the Discord draws its characters won, detached
    // the same way.
    ...detachedRows(db, `IN (${characters})`, [id]),
    // Its referrals both ways (referrals.js).
    ...referralRemoval(db, id),
    // The names taken off it and its characters (refused-names.js); a
    // guild's that waits stays, for its next leader.
    db.prepare("DELETE FROM refused_names WHERE user_id = ? AND kind IN ('character', 'account')").bind(id),
    db.prepare('UPDATE refused_names SET user_id = NULL WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM characters WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM email_links WHERE user_id = ?').bind(id),
    // Its link to a Discord account (discord.js) and that account's clicks
    // in the draws; the draws it won stay, detached with its characters.
    db.prepare('DELETE FROM discord_entries WHERE discord_id IN (SELECT discord_id FROM discord_links WHERE user_id = ?)').bind(id),
    db.prepare('DELETE FROM discord_links WHERE user_id = ?').bind(id),
    // Its gift codes taken stay, detached as its purchases (the account's id
    // made negative): a code for one character is taken for every account
    // once taken (gift-codes.js usedCodes), and deleting the record made it
    // free again for a new character of that name (the code review of
    // 13.11.2026). OR REPLACE: a record of an account deleted before with
    // the same id (the ids are given again) gives way to this one.
    db.prepare('UPDATE OR REPLACE gift_codes_used SET user_id = -user_id WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM chest_items WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM chest_goods WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM bug_report_images WHERE report_id IN (SELECT id FROM bug_reports WHERE user_id = ?)').bind(id),
    db.prepare('DELETE FROM bug_reports WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM login_failures WHERE identifier IN (?, ?)').bind(login.toLowerCase(), email ?? ''),
    // Its link to an Apple account is ended there by the cron (apple.js).
    endAppleLink(db, id, now),
    db.prepare('DELETE FROM users WHERE id = ?').bind(id),
  ]);
}

export async function me(context) {
  const session = await requireSession(context);
  const expiresAt = await refreshSession(context.env.DB, session, context.now);
  const headers = expiresAt ? { 'Set-Cookie': sessionCookie(session.token, expiresAt, context.now) } : {};
  const user = {
    ...session.user,
    testMode: testModeFor(context.env, session.user.login),
    tutorialTests: tutorialTestsFor(context.env, session.user.login),
    author: isAuthor(context.env, session.user),
    // The Discord account linked for the draws on the game's server, for
    // the Ustawienia, and the Punkty Systemu for linking one, given here to
    // an account linked without them (discord.js).
    ...(await accountDiscord(context.env.DB, session.userId, context.now)),
    ...(await serversWith(context.env, session.user, session.userId)),
  };
  // The author sees on the settings that players' bug reports wait.
  if (user.author) user.bugReports = await openBugReports(context.env.DB);
  return json({ user }, 200, headers);
}

// POST /api/me/language {language}: the PL | EN switch of the login screen
// and the Ustawienia (src/client/i18n.js), kept on the account, so that what
// the server sends it by itself can follow it. Only where English is on.
export async function setLanguage(context) {
  const session = await requireSession(context);
  if (!englishOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const body = await readJson(context.request);
  const chosen = validLanguage(body.language);
  await context.env.DB.prepare('UPDATE users SET language = ? WHERE id = ?').bind(chosen, session.userId).run();
  return json({ language: chosen });
}

// The day an account's name may change again, as the request's language
// writes it, Polish time: "12.12.2026, 01:13", in English "12/12/2026, 01:13".
const fromOptions = { timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' };
const fromFormats = { pl: new Intl.DateTimeFormat('pl-PL', fromOptions), en: new Intl.DateTimeFormat('en-GB', fromOptions) };

// POST /api/account/name {name}: the account's name for the chat (832 A,
// names.js), which the chat shows before the name of the character that
// writes, "Wędrowiec (Radomira)". By the rules of a character's name, not
// another account's name or another player's character's (no two players
// share a name), nor the account's login, and it changes at most once in
// accounts.days days (data/chat.json), a name taken off in between or not
// (removeAccountName); the first choice, also in place of a
// name the game does not allow (refused-names.js), at once. Before the days
// are up it changes for accounts.price Punkty Systemu of the character
// played now (#434, the author, 17.12.2026: "zmiany nazwy postaci (i nazwy
// konta [...]) za Punkty Systemu"), only when the page asked to pay (`paid`), and the days
// count again from the change. The answer is the account's name as the
// page sees it (accountNameView), with the character that paid.
export async function setAccountName(context) {
  const session = await requirePlayable(context);
  const body = await readJson(context.request);
  const words = content().chat.accounts;
  const name = checkedName(body.name, words);
  const db = context.env.DB;
  const row = await db.prepare('SELECT login, account_name, account_name_at, account_name_hint FROM users WHERE id = ?').bind(session.userId).first();
  if (row.account_name === name) throw new ApiError(409, 'same_account_name', words.same);
  // Nor the account's login, or a look of it: the chat shows the name to
  // everyone, and with the login a stranger would need only the password
  // (the security review of 12.11.2026).
  if (looksLike(name, row.login)) throw new ApiError(400, 'account_name_login', words.login);
  await refuseOrdered(db, ['character', 'account'], { userId: session.userId }, name);
  const { accountNameFrom } = accountNameView(row);
  const forced = session.renames.some((one) => one.kind === 'account');
  let payer = null;
  if (context.now < accountNameFrom) {
    const date = (fromFormats[language()] ?? fromFormats.pl).format(new Date(accountNameFrom));
    if (body.paid !== true) throw new ApiError(409, 'account_name_locked', withPoints(words.locked.replace('{date}', () => date), words.price));
    payer = (await requirePlayer(context)).player.row;
    if (payer.system_points < words.price) throw new ApiError(409, 'not_enough_points', withPoints(words.poor, words.price, payer.system_points));
  }
  const key = nameKey(name);
  const taken = () => new ApiError(409, 'account_name_taken', words.taken);
  if (await db.prepare(`SELECT 1 FROM characters WHERE name_key = ? AND user_id != ? AND ${OWN_CHARACTERS}`).bind(key, session.userId).first()) throw taken();
  // Nor one that looks like another player's character's or account's name,
  // the same letters but for some of another alphabet (names.js looksTaken,
  // as for the characters' names since the code review of 12.11.2026).
  if ((await looksTaken(db, OTHER_CHARACTERS, name, [session.userId])) || (await looksTaken(db, ACCOUNT_NAMES, name, [session.userId]))) throw taken();
  await refuseHeld(context, session.userId, name);
  const changed = () => new ApiError(409, 'account_changed', 'Konto zmieniło się w międzyczasie. Spróbuj jeszcze raz.');
  const rename = db
    .prepare('UPDATE users SET account_name = ?, account_name_key = ?, account_name_at = ?, account_name_hint = 1 WHERE id = ? AND account_name_at IS ?')
    .bind(name, key, context.now, session.userId, row.account_name_at ?? null);
  try {
    // Over the name read above only: of two changes at once one is saved;
    // a paid one also only from the character's row as it was read.
    if (payer) {
      const price = words.price;
      await atomically(
        db,
        [
          assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT system_points FROM characters WHERE id = ?) >= ? AND (SELECT account_name_at FROM users WHERE id = ?) IS ?', [
            payer.id,
            payer.version,
            payer.id,
            price,
            session.userId,
            row.account_name_at ?? null,
          ]),
          rename,
          db
            .prepare('UPDATE characters SET system_points = system_points - ?, system_points_paid = MAX(0, MIN(system_points_paid, system_points - ?)), version = version + 1 WHERE id = ?')
            .bind(price, price, payer.id),
        ],
        changed,
      );
    } else {
      await atomically(
        db,
        [
          assertion(db, '(SELECT account_name_at FROM users WHERE id = ?) IS ?', [session.userId, row.account_name_at ?? null]),
          rename,
          ...(forced ? [endWait(db, 'account', session.userId, 'changed', context.now)] : []),
        ],
        changed,
      );
    }
  } catch (error) {
    if (String(error?.message).includes('account_name_key')) throw taken();
    throw error;
  }
  const view = accountNameView({ account_name: name, account_name_at: context.now, account_name_hint: 1 });
  return json(payer || forced ? { ...view, character: characterView(await loadPlayer(db, session.userId), context.now) } : view);
}

// DELETE /api/account/name: the account goes without a name again (a player on
// the Discord, 2.01.2027: „Nie da się jej zmienić na pustą jeżeli bym zmienił
// zdanie”), for free and at any time. From now the chat shows the names of its
// characters alone, at the messages written before too, and anybody may take
// the name. The next name is free from the same day as a change would be
// (accountNameView), so a name taken off is no way around the days and the price.
export async function removeAccountName(context) {
  const session = await requirePlayable(context);
  const db = context.env.DB;
  const row = await db.prepare('SELECT account_name, account_name_at, account_name_hint FROM users WHERE id = ?').bind(session.userId).first();
  if (row.account_name === null) throw new ApiError(409, 'no_account_name', content().chat.accounts.noName);
  const { meta } = await db.prepare('UPDATE users SET account_name = NULL, account_name_key = NULL, account_name_hint = 1 WHERE id = ? AND account_name = ?').bind(session.userId, row.account_name).run();
  if (meta.changes === 0) throw new ApiError(409, 'account_changed', 'Konto zmieniło się w międzyczasie. Spróbuj jeszcze raz.');
  return json(accountNameView({ ...row, account_name: null, account_name_hint: 1 }));
}

// POST /api/account/name/hint: the chat told the player once where to set
// the account's name (832 A), and does not again.
export async function accountNameHintSeen(context) {
  const session = await requireSession(context);
  await context.env.DB.prepare('UPDATE users SET account_name_hint = 1 WHERE id = ?').bind(session.userId).run();
  return json({ accountNameHint: false });
}

// POST /api/account/rating: the game asked the account once for a rating
// in the Sklep Play (#396, src/client/rating.js), at an entry into the game,
// and does not again by itself. The first time is kept.
export async function ratingAsked(context) {
  const session = await requireSession(context);
  await context.env.DB.prepare('UPDATE users SET rating_asked_at = ? WHERE id = ? AND rating_asked_at IS NULL').bind(context.now, session.userId).run();
  return json({ ratingAsk: false });
}
