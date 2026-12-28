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
import { tell } from './door.js';
import { thisServer } from './features.js';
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
//
// Where the game has another server (`apart`), each has a path of its own, of
// those who began there: on that one of the accounts from the day they came
// (came_at), an old player's too, and on the game's own of the ones that chose
// it or have a character on it. How many were `made` in the time and how many of
// them `chose` a server says the game's own, where every account is made.
const FUNNEL_DAYS = [7, 30, 0];
const CAME = 'COALESCE(u.came_at, u.created_at)';
const ownOf = (alias) => `${alias}.${OWN_CHARACTERS}`;
const isHome = () => thisServer() === '0';
function funnelQuery(db, since, now, apart) {
  const count = (what) => `COUNT(*) FILTER (WHERE here AND ${what})`;
  return db
    .prepare(
      `SELECT COUNT(*) AS made, COUNT(*) FILTER (WHERE has_character OR server IS NOT NULL OR servers IS NOT NULL) AS chose,
         ${count('1')} AS accounts, ${count('has_character')} AS characters, ${count('intro')} AS intro, ${count('trip')} AS trip,
         ${count('came_at <= ?2')} AS day_old, ${count('came_at <= ?2 AND seen_at >= came_at + ?4')} AS day_back,
         ${count('came_at <= ?3')} AS week_old, ${count('came_at <= ?3 AND seen_at >= came_at + ?5')} AS week_back
       FROM (
         SELECT *, ${apart && isHome() ? "has_character OR server IS '0'" : '1'} AS here FROM (
           SELECT ${CAME} AS came_at, u.seen_at, u.server, u.servers,
             EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id AND ${ownOf('c')}) AS has_character,
             EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id AND ${ownOf('c')}
               AND (c.tutorial IS NULL OR EXISTS (SELECT 1 FROM json_each(c.tutorial) t WHERE t.value = 'ending'))) AS intro,
             EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id AND ${ownOf('c')} AND (c.level > 1 OR c.xp > 0)) AS trip
           FROM users u
           WHERE ${CAME} >= ?1
         )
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

// The numbers of this server: the questions, and the answers as the panel shows
// them, with those only a game of two servers asks for in `apart`.
const numbersAsked = (db, now, apart) => [
  db
    .prepare(
      `SELECT COUNT(*) AS accounts, COUNT(u.google_sub) AS google, COUNT(*) FILTER (WHERE ${CAME} >= ?1) AS new_accounts, COUNT(*) FILTER (WHERE u.seen_at >= ?2) AS online,
         (SELECT COUNT(*) FROM characters WHERE ${OWN_CHARACTERS}) AS characters,
         (SELECT COUNT(*) FROM characters WHERE ${OWN_CHARACTERS} AND created_at >= ?1) AS new_characters
       FROM users u WHERE u.created_at > ${BEFORE_ALL}`,
    )
    .bind(now - DAY, now - content().community.trade.onlineSeconds * 1000),
  ...FUNNEL_DAYS.map((days) => funnelQuery(db, days > 0 ? now - days * DAY : 0, now, apart)),
];
function numbersFrom([counted, ...funnels]) {
  const total = counted.results[0];
  const counts = { accounts: total.accounts, google: total.google, newAccounts: total.new_accounts, characters: total.characters, newCharacters: total.new_characters };
  const rows = funnels.map(({ results }) => results[0]);
  const funnel = rows.map((row, index) => funnelView(FUNNEL_DAYS[index], row));
  return {
    counts,
    funnel,
    apart: { id: thisServer(), counts: { ...counts, online: total.online }, funnel: isHome() ? funnel.map((one, index) => ({ ...one, made: rows[index].made, chose: rows[index].chose })) : funnel },
  };
}

// The players' bug reports (bugs.js), which wait on the game's own server for
// every one of them: the open ones first, newest first, each with whether a
// screenshot came with it (only that: the picture comes by itself,
// bugReportImage), and how many are open, also beyond the list's 200 (the code
// review).
const bugsAsked = (db) => [
  db.prepare(
    `SELECT b.*, u.login, EXISTS (SELECT 1 FROM bug_report_images i WHERE i.report_id = b.id) AS image
     FROM bug_reports b LEFT JOIN users u ON u.id = b.user_id
     ORDER BY b.resolved_at IS NOT NULL, b.created_at DESC, b.id DESC
     LIMIT 200`,
  ),
  db.prepare('SELECT COUNT(*) AS count FROM bug_reports WHERE resolved_at IS NULL'),
];
const bugsFrom = ([bugs, open]) => ({
  openBugs: open.results[0].count,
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

const playedView = (row) => ({ name: row.name, className: content().classesById[row.class_id]?.name ?? row.class_id, level: row.level, classLevel: row.class_level });

// What the panel on the game's other server shows of this one (behind-door.js):
// its numbers; of the game's own, the reports of errors too, and of another, the
// characters its players play there, of the accounts `ids`, by the account.
const WAIT_MS = 5000;
const otherServer = (env) => (isHome() ? (env.SERVERS && env.S1) || null : (env.S0 ?? null));
export async function panelThere({ DB: db }, { ids }, now) {
  const home = isHome();
  const played = db.prepare("SELECT user_id, name, class_id, level, class_level FROM characters WHERE role = 'player' AND user_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids));
  const beside = home ? bugsAsked(db) : [played];
  const results = await db.batch([...beside, ...numbersAsked(db, now, true)]);
  const { apart } = numbersFrom(results.slice(beside.length));
  return { ...apart, ...(home ? bugsFrom(results) : { played: Object.fromEntries(results[0].results.map((row) => [row.user_id, playedView(row)])) }) };
}

// GET /api/author. In a game of two servers also `servers`, the numbers of each,
// told apart ({ id, away: true } of one that does not answer now), and by an
// account of the game's own list the character it plays on the other (`there`).
export async function authorPanel(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { env, now } = context;
  const db = env.DB;
  const other = otherServer(env);
  const [rows, mails, bugs, open, ...numbers] = await db.batch([
    db.prepare(
      `SELECT u.id, u.login, u.email, u.google_sub IS NOT NULL AS google, u.email_confirmed_at IS NOT NULL AS email_confirmed, u.created_at, u.chat_muted_until, u.chat_moderator, u.chat_veteran,
         c.name, c.class_id, c.level, c.class_level, c.created_at AS character_created_at,
         (SELECT COUNT(*) FROM characters o WHERE o.user_id = u.id AND o.${OWN_CHARACTERS}) AS character_count
       FROM users u LEFT JOIN characters c ON c.user_id = u.id AND c.role = 'player'
       WHERE u.created_at > ${BEFORE_ALL}
       ORDER BY ${CAME} DESC, u.id DESC
       LIMIT 1000`,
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
    ...bugsAsked(db),
    ...numbersAsked(db, now, Boolean(other)),
  ]);
  const { counts, funnel, apart } = numbersFrom(numbers);
  const there =
    other &&
    (await tell(other, 'panel', { ids: isHome() ? rows.results.map((row) => row.id) : [] }, WAIT_MS).catch((error) => {
      console.error(error);
      return { id: isHome() ? '1' : '0', away: true };
    }));
  const { played = {}, bugs: theirs, openBugs, ...numbersThere } = there ?? {};
  // The reports and the testers' addresses are the game's own server's.
  const reports = isHome() ? bugsFrom([bugs, open]) : { bugs: theirs ?? [], openBugs: openBugs ?? 0 };
  return json({
    counts: { bugs: reports.openBugs, ...counts },
    emails: isHome() ? mails.results.map((row) => row.email) : [],
    funnel,
    ...(there && { servers: [apart, numbersThere].sort((one, next) => one.id - next.id) }),
    accounts: rows.results.map((row) => ({
      login: row.login,
      email: row.email,
      google: Boolean(row.google),
      // Confirmed with the link, or by Google (sessions.js).
      emailConfirmed: Boolean(row.google) || Boolean(row.email_confirmed),
      createdAt: row.created_at,
      // The character the account plays now, and how many it has.
      characters: row.character_count,
      character: row.name && { ...playedView(row), createdAt: row.character_created_at },
      ...(played[row.id] && { there: played[row.id] }),
      // The chat (chat.js): until when the account may not write, and
      // whether it moderates or is a veteran.
      chatMutedUntil: row.chat_muted_until > now ? row.chat_muted_until : null,
      chatModerator: row.chat_moderator === 1,
      chatVeteran: row.chat_veteran === 1,
    })),
    bugs: reports.bugs,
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
         u.created_at, u.seen_at, u.chat_muted_until, u.chat_moderator, u.chat_veteran,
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
      chatVeteran: user.chat_veteran === 1,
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

// GET /api/author/chat/ranks: "Przegląd rang" (the author, 28.12.2026: „żebym łatwiej mógł
// nadawać rangi weteranów i moderatorów, potrzebuję zrobić redukcję i wymianę”): every
// account with a rank in the chat, the ones last in the game first, each with the character
// in play, or the one played last.
export async function authorRanks(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { results } = await context.env.DB.prepare(
    `SELECT u.login, u.account_name, u.created_at, u.seen_at, u.chat_moderator, u.chat_veteran, c.name, c.level
     FROM users u LEFT JOIN characters c ON c.id =
       (SELECT o.id FROM characters o WHERE o.user_id = u.id AND ${ownOf('o')} ORDER BY o.role = 'player' DESC, o.seen_at DESC, o.id LIMIT 1)
     WHERE u.chat_moderator = 1 OR u.chat_veteran = 1
     ORDER BY u.seen_at IS NULL, u.seen_at DESC, u.id`,
  ).all();
  return json({
    ranks: results.map((row) => ({
      login: row.login,
      accountName: row.account_name ?? null,
      name: row.name ?? null,
      level: row.level ?? null,
      createdAt: row.created_at,
      seenAt: row.seen_at ?? null,
      moderator: row.chat_moderator === 1,
      veteran: row.chat_veteran === 1,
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
