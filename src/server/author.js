// The author's panel: how many accounts and characters the game has, and
// every account with its e-mail, its character, its silence in the chat and
// whether it moderates the chat. Only the author's account
// sees it (AUTHOR_LOGINS in wrangler.jsonc), and only once it is bound to
// Google, so that no password opens it (accounts.js); anyone else gets "not
// found". The e-mail is the one Google confirmed: an account made with
// Google has it from the start, one linked later from the link or its next
// Google sign-in (google.js).

import { skillDemo } from '../engine/index.js';
import { content } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { BEFORE_ALL } from './insight-guests.js';
import { nameKey } from './names.js';
import { OWN_CHARACTERS } from './roles.js';
import { requireSession } from './sessions.js';

const DAY = 24 * 3600000;

export function isAuthor(env, user) {
  const logins = String(env.AUTHOR_LOGINS ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return Boolean(user?.google) && logins.includes(String(user.login).toLowerCase());
}

// The new players' path (1027, the author's „Lejek nowych graczy”): of the
// accounts made in the last 7 or 30 days, or ever (0), how many made a
// character, read the introduction to its end (its last card, "ending"; a
// character without an introduction counts as having read it), came back
// from a first expedition (any XP), and were in the game again a day and a
// week after the account was made (users.seen_at, the page's heartbeat in
// online.js: the last time, so "a day after" means at least a day after).
// Those two count only the accounts old enough for them.
const FUNNEL_DAYS = [7, 30, 0];
const ownOf = (alias) => `${alias}.${OWN_CHARACTERS}`;
function funnelQuery(db, since, now) {
  return db
    .prepare(
      `SELECT COUNT(*) AS accounts,
         COALESCE(SUM(has_character), 0) AS characters,
         COALESCE(SUM(intro), 0) AS intro,
         COALESCE(SUM(trip), 0) AS trip,
         COALESCE(SUM(created_at <= ?2), 0) AS day_old,
         COALESCE(SUM(created_at <= ?2 AND seen_at >= created_at + ?4), 0) AS day_back,
         COALESCE(SUM(created_at <= ?3), 0) AS week_old,
         COALESCE(SUM(created_at <= ?3 AND seen_at >= created_at + ?5), 0) AS week_back
       FROM (
         SELECT u.created_at, u.seen_at,
           EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id AND ${ownOf('c')}) AS has_character,
           EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id AND ${ownOf('c')}
             AND (c.tutorial IS NULL OR EXISTS (SELECT 1 FROM json_each(c.tutorial) t WHERE t.value = 'ending'))) AS intro,
           EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id AND ${ownOf('c')} AND (c.level > 1 OR c.xp > 0)) AS trip
         FROM users u
         WHERE u.created_at >= ?1
       )`,
    )
    .bind(since, now - DAY, now - 7 * DAY, DAY, 7 * DAY);
}
const funnelView = (days, row) => ({
  days,
  accounts: row.accounts,
  characters: row.characters,
  intro: row.intro,
  trip: row.trip,
  dayBack: row.day_back,
  dayOld: row.day_old,
  weekBack: row.week_back,
  weekOld: row.week_old,
});

export async function authorPanel(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const db = context.env.DB;
  const since = context.now - DAY;
  const [counts, rows, bugs, mails, ...funnels] = await db.batch([
    db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM users WHERE created_at > ${BEFORE_ALL}) AS accounts,
           (SELECT COUNT(*) FROM users WHERE google_sub IS NOT NULL) AS google,
           (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS new_accounts,
           (SELECT COUNT(*) FROM characters WHERE ${OWN_CHARACTERS}) AS characters,
           (SELECT COUNT(*) FROM characters WHERE ${OWN_CHARACTERS} AND created_at >= ?) AS new_characters,
           (SELECT COUNT(*) FROM bug_reports WHERE resolved_at IS NULL) AS open_bugs`,
      )
      .bind(since, since),
    db.prepare(
      `SELECT u.login, u.email, u.google_sub IS NOT NULL AS google, u.email_confirmed_at IS NOT NULL AS email_confirmed, u.created_at, u.chat_muted_until, u.chat_moderator,
         c.name, c.class_id, c.level, c.class_level, c.created_at AS character_created_at,
         (SELECT COUNT(*) FROM characters o WHERE o.user_id = u.id AND o.${OWN_CHARACTERS}) AS character_count
       FROM users u LEFT JOIN characters c ON c.user_id = u.id AND c.role = 'player'
       WHERE u.created_at > ${BEFORE_ALL}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT 1000`,
    ),
    // The players' bug reports (bugs.js): the open ones first, newest first,
    // each with whether a screenshot came with it (only that: the picture
    // comes by itself, bugReportImage).
    db.prepare(
      `SELECT b.*, u.login, EXISTS (SELECT 1 FROM bug_report_images i WHERE i.report_id = b.id) AS image
       FROM bug_reports b LEFT JOIN users u ON u.id = b.user_id
       ORDER BY b.resolved_at IS NOT NULL, b.created_at DESC, b.id DESC
       LIMIT 200`,
    ),
    // The e-mail of every account that signs in with Google, once, for the
    // list of testers of the Google Play test (the author, 14.11.2026:
    // "zgarnij liste mailingową dostępną ze strony Panelu Autora", "daj
    // tylko tych co sie logowali przez Google"): the address Google
    // confirmed, a Google account's own.
    db.prepare(
      `SELECT DISTINCT lower(trim(email)) AS email FROM users
       WHERE google_sub IS NOT NULL AND email IS NOT NULL AND trim(email) != ''
       ORDER BY 1`,
    ),
    ...FUNNEL_DAYS.map((days) => funnelQuery(db, days > 0 ? context.now - days * DAY : 0, context.now)),
  ]);
  const total = counts.results[0];
  return json({
    counts: {
      // All the open ones, also beyond the list's 200 (the code review).
      bugs: total.open_bugs,
      accounts: total.accounts,
      google: total.google,
      newAccounts: total.new_accounts,
      characters: total.characters,
      newCharacters: total.new_characters,
    },
    emails: mails.results.map((row) => row.email),
    funnel: FUNNEL_DAYS.map((days, index) => funnelView(days, funnels[index].results[0])),
    accounts: rows.results.map((row) => ({
      login: row.login,
      email: row.email,
      google: Boolean(row.google),
      // Confirmed with the link, or by Google (sessions.js).
      emailConfirmed: Boolean(row.google) || Boolean(row.email_confirmed),
      createdAt: row.created_at,
      // The character the account plays now, and how many it has.
      characters: row.character_count,
      character: row.name && {
        name: row.name,
        className: content().classesById[row.class_id]?.name ?? row.class_id,
        level: row.level,
        classLevel: row.class_level,
        createdAt: row.character_created_at,
      },
      // The chat (chat.js): until when the account may not write, and
      // whether it moderates.
      chatMutedUntil: row.chat_muted_until > context.now ? row.chat_muted_until : null,
      chatModerator: row.chat_moderator === 1,
    })),
    bugs: bugs.results.map((bug) => ({
      id: bug.id,
      login: bug.login ?? null,
      character: bug.character,
      text: bug.text,
      screen: bug.screen,
      version: bug.version,
      device: bug.device,
      details: bug.details ?? null,
      createdAt: bug.created_at,
      resolvedAt: bug.resolved_at,
      image: bug.image === 1,
    })),
  });
}

// GET /api/author/search?q=…: a player by name (1027; the author: „dodaj
// opcje wyszukania konkretnego gracza po pseudonimie w grze (jakbym chcial
// jego maila albo cokolwiek)”). The accounts whose character's name,
// account name, login or e-mail holds the words, also a name taken off it
// that waits for a change (author-names.js), the latest in the game
// first, at most SEARCH_MAX, each with every character it has.
const SEARCH_MAX = 20;
export async function authorSearch(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const words = (new URL(context.request.url).searchParams.get('q') ?? '').trim();
  if (words.length < 2 || words.length > 64) throw new ApiError(400, 'invalid_query', 'Wpisz od 2 do 64 znaków.');
  const like = `%${nameKey(words).replace(/[\\%_]/g, (sign) => `\\${sign}`)}%`;
  const db = context.env.DB;
  const found = await db
    .prepare(
      `SELECT u.id, u.login, u.account_name, u.email, u.google_sub IS NOT NULL AS google, u.email_confirmed_at IS NOT NULL AS email_confirmed,
         u.created_at, u.seen_at, u.chat_muted_until, u.chat_moderator,
         (SELECT r.name FROM refused_names r WHERE r.kind = 'account' AND r.subject_id = u.id AND r.ended_at IS NULL) AS refused
       FROM users u
       WHERE lower(u.login) LIKE ?1 ESCAPE '\\' OR COALESCE(u.account_name_key, '') LIKE ?1 ESCAPE '\\' OR lower(COALESCE(u.email, '')) LIKE ?1 ESCAPE '\\'
         OR EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id AND ${ownOf('c')} AND c.name_key LIKE ?1 ESCAPE '\\')
         OR EXISTS (SELECT 1 FROM refused_names r WHERE r.user_id = u.id AND r.ended_at IS NULL AND r.kind IN ('character', 'account') AND r.name_key LIKE ?1 ESCAPE '\\')
       ORDER BY u.seen_at IS NULL, u.seen_at DESC, u.id DESC
       LIMIT ${SEARCH_MAX + 1}`,
    )
    .bind(like)
    .all();
  const users = found.results.slice(0, SEARCH_MAX);
  const characters = users.length
    ? (
        await db
          .prepare(
            `SELECT id, user_id, name, class_id, level, class_level, role, created_at, seen_at,
               (SELECT r.name FROM refused_names r WHERE r.kind = 'character' AND r.subject_id = characters.id AND r.ended_at IS NULL) AS refused
             FROM characters
             WHERE user_id IN (SELECT value FROM json_each(?)) AND ${OWN_CHARACTERS}
             ORDER BY role = 'player' DESC, created_at`,
          )
          .bind(JSON.stringify(users.map((user) => user.id)))
          .all()
      ).results
    : [];
  return json({
    more: found.results.length > SEARCH_MAX,
    accounts: users.map((user) => ({
      id: user.id,
      login: user.login,
      accountName: user.account_name ?? null,
      // The name that waits for a change (author-names.js), as it was.
      refused: user.refused ?? null,
      email: user.email,
      google: Boolean(user.google),
      emailConfirmed: Boolean(user.google) || Boolean(user.email_confirmed),
      createdAt: user.created_at,
      seenAt: user.seen_at ?? null,
      chatMutedUntil: user.chat_muted_until > context.now ? user.chat_muted_until : null,
      chatModerator: user.chat_moderator === 1,
      characters: characters
        .filter((one) => one.user_id === user.id)
        .map((one) => ({
          id: one.id,
          name: one.name,
          refused: one.refused ?? null,
          className: content().classesById[one.class_id]?.name ?? one.class_id,
          level: one.level,
          classLevel: one.class_level,
          playing: one.role === 'player',
          createdAt: one.created_at,
          seenAt: one.seen_at ?? null,
        })),
    })),
  });
}

// How many bug reports wait for the author, for the dot on the settings.
export async function openBugReports(db) {
  return (await db.prepare('SELECT COUNT(*) AS count FROM bug_reports WHERE resolved_at IS NULL').first()).count;
}

// { id, done }: the author marks a bug report done, or open again.
export async function resolveBugReport(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const body = await readJson(context.request);
  if (!Number.isInteger(body.id)) throw new ApiError(400, 'invalid_report', 'Nie ma takiego zgłoszenia.');
  const result = await context.env.DB.prepare('UPDATE bug_reports SET resolved_at = ? WHERE id = ?')
    .bind(body.done === false ? null : context.now, body.id)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(404, 'invalid_report', 'Nie ma takiego zgłoszenia.');
  return json({ ok: true, open: await openBugReports(context.env.DB) });
}

// GET /api/author/bugs/image?id=N: the screenshot sent with a report
// (bugs.js), for the panel's <img>, as the kind its first bytes told.
// Opened on its own, it is a picture and nothing more (the CSP).
export async function bugReportImage(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const id = new URL(context.request.url).searchParams.get('id') ?? '';
  const image = /^[1-9]\d{0,14}$/.test(id)
    ? await context.env.DB.prepare('SELECT type, data FROM bug_report_images WHERE report_id = ?').bind(Number(id)).first()
    : null;
  if (!image) throw new ApiError(404, 'not_found', 'Nie ma takiego zrzutu ekranu.');
  // D1 gives a BLOB as an array of bytes.
  return new Response(new Uint8Array(image.data), {
    headers: {
      'Content-Type': image.type,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}

// The author's preview of the skills: every skill with its class, and a short
// recorded fight that shows one of them (skill-demo.js), for the arena.
export async function authorSkills(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  return json({
    skills: [
      ...content().skills.map((skill) => ({ id: skill.id, name: skill.name, style: skill.style, className: content().classesById[skill.classId].name })),
      // The evolutions' skills, under the evolution's name and its class's.
      ...content().evolutionSkills.map((skill) => ({
        id: skill.id,
        name: skill.name,
        style: skill.style,
        className: `${content().evolutionsById[skill.evolution].name} (${content().classesById[skill.classId].name})`,
      })),
    ],
  });
}

export async function authorSkillDemo(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  if (!content().skillsById[context.params.id]) throw new ApiError(404, 'not_found', 'Nie ma takiej umiejętności.');
  return json({ fight: skillDemo(context.params.id, content()) });
}
