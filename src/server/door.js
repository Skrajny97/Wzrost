// The door to the game's other servers (DECISIONS.md, „Serwer 1: własna baza
// i własny Worker za drzwiami” and „Jedno konto na wszystkich serwerach”).
// Server 1 is this same code in a Worker and a database of its own
// (tools/servers.mjs), with no address: a request for it comes to the game's
// Worker as /api/s1/…, and goes on as it came, with its body, its headers and
// what Cloudflare says of it, through the binding `env.S1`, which a release
// makes where SERVERS in wrangler.jsonc is not "". SERVERS says who gets to it.
//
// The account is one, and server 0's: only here one signs in, and only here
// the session in the cookie counts. So the door looks it up for every request
// it lets through, and one that ended here (a sign-out, a new password, any
// other way) has ended on every server at once, with nothing to tell them.
// Server 1 keeps a copy of the account's row, under the same number, and of
// the session (behind-door.js): its characters belong to that row, and every
// part of the game reads the account in its own database. The copy is made
// anew at each start there (GET /api/s1/me) and after each change of the
// account asked for there, and never changed by server 1: its own on each
// server are only the columns not named here, as the chat's name and rules,
// the days in a row and the chest. The chat's moderators are copied too: whom
// the author names keeps order wherever he plays.
//
// Which server an account plays on is the player's choice (servers.js), and the
// page puts the number on its requests (src/client/server.js).

import { isAuthor, openBugReports } from './author.js';
import { accountDiscord } from './discord.js';
import { NO_PASSWORD } from './google.js';
import { ApiError, json } from './http.js';
import { referralCode } from './referrals.js';
import { serversWith } from './servers.js';
import { accountWaits, getSession, refreshSession } from './sessions.js';

const SERVER = /^\/api\/s([1-9])(?=\/)/;
// The name the servers call each other by, when they speak themselves and pass
// no player's request on (behind-door.js). No address of the internet can be
// this one, so nobody else can.
export const DOOR = 'door';
// How long one waits for the other's answer, so that no tap of a player hangs.
const WAIT_MS = 15000;

// What of the account server 1 copies at each start there. Never the
// password: a word that no password matches says only that there is one.
export const COPIED = [
  'login', 'email', 'password_hash', 'google_sub', 'apple_sub', 'email_confirmed_at', 'email_required', 'language',
  'age_confirmed_at', 'age_required', 'adult_confirmed_at', 'adult_answered_at', 'purchases_blocked', 'referral_code', 'referred_by', 'rating_asked_at', 'chat_moderator', 'chat_veteran',
];
// And once, as the account first comes there: when it was made, by which a
// number given again to another person is told, and whether it skips the
// narrator, its own on each server from then on.
export const COPIED_ONCE = ['created_at', 'skip_tutorials'];
const PASSWORD_HERE = 'server 0';

// What is asked of the account and not of the game: server 0 answers it, as
// if asked without the number. The phones too: they are the account's, and
// server 0 sends them what came due on every server (push.js). And the servers
// to choose from. And "Co nowego?", which is one for every server, with the
// author's hand on it, on the reports of errors, on the chat's ranks and on
// the Salon Gier of the iPhone app (parlour.js).
const ACCOUNT = /^\/(auth\/.+|me\/.+|account\/rating|push\/.+|discord\/.+|servers|news(\/(entry|seen|asked))?|author\/(news(\/.+)?|bugs\/.+|chat\/moderator|chat\/veteran|chat\/ranks|ios-parlour))$/;
// Of it, what may change the row.
const CHANGES = /^\/(auth|me|account)\//;
// What is in one place for every server, on server 0, and goes by the character
// played on the other (insight-guests.js): the votes and the comments under
// "Co nowego?", the talks with the author, his votes and the reports of errors.
const GUESTS = /^\/(news\/(latest|vote|talk(\/(rules|delete|report|block|hidden|translate|moderate))?)|insight\/(talks|topic|topics(\/close)?|posts(\/(edit|delete|report|hide|translate|moderate))?|rules|pictures|votes(\/(edit|end|delete))?|vote)|bug-reports)$/;
// Of it, what writes in that name.
const GUEST_WRITES = /^\/(news\/talk|insight\/(topics|posts))$/;
// And what is one for every server but for the numbers in it, which are those of
// the server the page is on (faq.js).
const BY_NUMBERS = /^\/(faq|author\/faq(\/.+)?)$/;

// The number of the server the address names (/api/s1/…), or undefined: this
// look is all that a request of the game itself pays for the door.
export const serverNamed = (path) => SERVER.exec(path)?.[1];

// The request by the address every part of the game knows, /api/me for
// /api/s1/me, and `url` with it.
export function withoutServer(request, url) {
  url.pathname = url.pathname.replace(SERVER, '/api');
  return new Request(url, request);
}

// Whether an account may go to another server: where there is one, for those
// SERVERS names.
export const opensTo = (env, user) => Boolean(env.S1) && (env.SERVERS === 'authors' ? isAuthor(env, user) : env.SERVERS === 'on');

// A request for another server: its answer, or, of the account, server 0's
// (`here` answers a request as the game's own, for a guest in the name of the
// character played there). Null where the door is closed, for an address the
// game does not know.
export async function throughDoor(server, request, env, url, here) {
  const there = env[`S${server}`];
  if (!env.SERVERS || !there) return null;
  const now = Date.now();
  const session = await getSession(env.DB, request, now);
  if (!opensTo(env, session?.user)) return null;

  const path = url.pathname.replace(SERVER, '');
  const plays = session !== null && !accountWaits(session.user);
  const start = path === '/me' && request.method === 'GET' && plays;
  // The account's own, "Usuń konto" with it; and who it is, while it is nobody
  // or cannot play yet, as its e-mail or its player's age waits.
  if (ACCOUNT.test(path) || (path === '/me' && !start)) {
    const answer = await here(withoutServer(request, url));
    if (answer.ok && request.method !== 'GET' && CHANGES.test(path)) await comeAgain(server, there, env, request, now);
    return answer;
  }
  if (BY_NUMBERS.test(path)) return here(withoutServer(request, url), { server });
  // An account that cannot play yet reports an error too, of the e-mail that
  // has not come.
  if (GUESTS.test(path)) return here(withoutServer(request, url), session && (await guestFrom(server, there, session, path, request.method)));
  // Such a one comes no further than any stranger: to the content, which the
  // page needs of the server it is on.
  if (!plays) return there.fetch(signedOut(request));
  if (start) await comeIn(server, there, env, session, now);
  const answer = await there.fetch(request);
  if (start && answer.ok) return withAccount(answer, env, session, server, now);
  // A character made there: when it is the account's first, the points that
  // waited for one went with it, and the page gets it with them.
  if (path === '/character' && request.method === 'POST' && answer.ok) return (await firstThere(server, there, env, session, now, request)) ?? answer;
  // It does not know a session just begun: in, and asked once more.
  if (answer.status !== 401 || start || request.method !== 'GET') return answer;
  await comeIn(server, there, env, session, now);
  return there.fetch(request);
}

// The account as it plays there, for what server 0 answers for every server
// (insight-guests.js). An error is reported also while that server does not
// answer, as it may be about that.
async function guestFrom(server, there, session, path, method) {
  try {
    return { server, ...(await tell(there, 'guest', { id: session.userId, writes: method === 'POST' && GUEST_WRITES.test(path) })) };
  } catch (error) {
    if (path !== '/bug-reports') throw error;
    console.error(error);
    return { server, character: null };
  }
}

// GET /api/s1/me with what server 0 alone knows of the account: the servers it
// may choose from, its Discord account, and for the author the reports of errors
// that wait.
async function withAccount(answer, env, session, server, now) {
  const { user, ...rest } = await answer.json();
  const known = {
    ...(await accountDiscord(env.DB, session.userId, now)),
    ...(await serversWith(env, session.user, session.userId, server)),
    ...(isAuthor(env, session.user) && { bugReports: await openBugReports(env.DB) }),
  };
  const headers = new Headers(answer.headers);
  headers.delete('Content-Length');
  return new Response(JSON.stringify({ ...rest, user: { ...user, ...known } }), { headers });
}

// The character just made there, as it is with the points handed over; null
// where none were, or where it cannot be read now, and it is shown as made.
async function firstThere(server, there, env, session, now, request) {
  try {
    if (!(await comeIn(server, there, env, session, now))) return null;
    const headers = new Headers(request.headers);
    for (const name of ['Content-Type', 'Content-Length']) headers.delete(name);
    const fresh = await there.fetch(new Request(request.url, { headers }));
    return fresh.ok ? new Response(fresh.body, { status: 201, headers: fresh.headers }) : null;
  } catch (error) {
    console.error(error);
    return null;
  }
}

// The account and its session as they are now, for server 1 to keep a copy of
// (behind-door.js). First written down here that it has been there, so that
// "Usuń konto" knows where to look for it.
//
// The Punkty Systemu that wait for the account's first character (for its
// e-mail, for a player's link) go to that character on whichever server it is:
// once there is one there and none here, they are counted as sent
// (points_there) and told. Server 1 hears that number each time and gives what
// it has not given yet, so nothing is lost and nothing comes twice. Whether
// some went now.
async function comeIn(server, there, env, session, now) {
  const db = env.DB;
  const NONE_HERE = 'NOT EXISTS (SELECT 1 FROM characters WHERE user_id = users.id)';
  const columns = [...COPIED_ONCE, ...COPIED].map((column) => (column === 'password_hash' ? `CASE password_hash WHEN '${NO_PASSWORD}' THEN password_hash ELSE '${PASSWORD_HERE}' END AS password_hash` : column));
  const { servers, points_there: sent, waits, ...account } = await db
    .prepare(`SELECT id, servers, points_there, system_points_waiting > 0 AND ${NONE_HERE} AS waits, ${columns.join(', ')} FROM users WHERE id = ?`)
    .bind(session.userId)
    .first();
  // The account's code for "Poleć grę" is looked up here as someone signs up,
  // so server 1 must not make another one.
  account.referral_code ??= await referralCode(db, session.userId);
  if (!beenTo(servers).includes(server)) await db.prepare('UPDATE users SET servers = ? WHERE id = ?').bind([...beenTo(servers), server].join(), session.userId).run();
  const keep = (points) => tell(there, 'account', { account, points, session: { id: session.id, expiresAt: session.expiresAt } });
  const { plays } = await keep(sent);
  const more =
    waits && plays
      ? await db
          .prepare(`UPDATE users SET points_there = points_there + system_points_waiting, system_points_waiting = 0 WHERE id = ? AND ${NONE_HERE} RETURNING points_there`)
          .bind(session.userId)
          .first('points_there')
      : null;
  if (more !== null) await keep(more);
  // Extended past half of its life by the same rule as the copy, which sends
  // the cookie (accounts.js, me).
  await refreshSession(db, session, now);
  return more !== null;
}

// After a change of the account asked for on another server, that server hears
// of it at once: the answer to „Masz skończone 18 lat?” is read there by the
// very next request. The change is made whether or not it hears.
async function comeAgain(server, there, env, request, now) {
  try {
    const session = await getSession(env.DB, request, now);
    if (session && !accountWaits(session.user)) await comeIn(server, there, env, session, now);
  } catch (error) {
    console.error(error);
  }
}

const beenTo = (servers) => (servers ? servers.split(',') : []);

// "Usuń konto": on every other server the account has been to, and then here
// (`remove`). Should one not answer, nothing is deleted here either, and the
// player tries again.
export async function deleteEverywhere(env, userId, remove) {
  const servers = env.SERVERS ? beenTo(await env.DB.prepare('SELECT servers FROM users WHERE id = ?').bind(userId).first('servers')) : [];
  const forget = async (server) => tell(env[`S${server}`], 'forget', { id: userId });
  try {
    for (const server of servers) await forget(server);
  } catch (error) {
    console.error(error);
    throw new ApiError(503, 'server_away', 'Nie udało się teraz usunąć konta. Spróbuj ponownie za chwilę.');
  }
  await remove();
  // Another of the account's phones may have come in there in between; now
  // none can.
  for (const server of servers) await forget(server).catch((error) => console.error(error));
}

// Words from one server to another (`there`, its binding), and its answer;
// fails where it does not answer in the time it has.
export async function tell(there, what, words, wait = WAIT_MS) {
  const answer = await there.fetch(`https://${DOOR}/api/${what}`, { method: 'POST', body: JSON.stringify(words), signal: AbortSignal.timeout(wait) });
  if (!answer.ok) throw new Error(`Behind the door, ${what}: ${answer.status}`);
  return answer.json();
}

function signedOut(request) {
  if (!request.headers.has('Cookie')) return request;
  const headers = new Headers(request.headers);
  headers.delete('Cookie');
  return new Request(request, { headers });
}
